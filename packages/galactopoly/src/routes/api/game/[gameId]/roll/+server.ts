/**
 * Roll dice endpoint
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GalactopolyGameState } from '$lib/game/state/GalactopolyGameState';
import { DiceRoller } from '$lib/game/mechanics/DiceRoller';
import { LandingHandler } from '$lib/game/mechanics/LandingHandler';
import { wouldPassHyperwarp } from '$lib/game/constants/movementOrder';
import { validateAndLoadGame, saveGameState, notifyGameUpdate, handleApiError, createPlayerEvent } from '$lib/server/api-utils';
import { formatPlayerNameForLog } from '$lib/utils/logMessageUtils';
import { createMovementReplay, createGoToPrisonReplays, addReplayToState, type DiceRoll } from '$lib/server/movementReplayUtils';
import { processAutomaticLandingActions } from '$lib/server/landingActionUtils';

/**
 * Validates that the player can roll dice
 */
function validateDiceRoll(gameState: GalactopolyGameState, playerSlot: number): Response | null {
    // Allow rolling again if doubles were rolled (unless 3 doubles = jail)
    const canRollAgain = gameState.state.lastDiceRoll?.isDoubles &&
                        gameState.state.doublesCount > 0 &&
                        gameState.state.doublesCount < 3;

    // If hasRolled is true and player cannot roll again, reject the request
    // If hasRolled is false, player can always roll (first roll of turn or after doubles)
    // If hasRolled is true but canRollAgain is true, allow the roll (doubles from previous roll)
    if (gameState.state.hasRolled && !canRollAgain) {
        return json({ error: 'Already rolled this turn' }, { status: 400 });
    }

    // Check if in jail
    if (gameState.isPlayerInJail(playerSlot)) {
        return json({ error: 'Player is in jail. Use jail action endpoint.' }, { status: 400 });
    }

    return null;
}

/**
 * Handle triple doubles - player goes to jail
 */
function handleTripleDoubles(
    gameState: GalactopolyGameState,
    playerSlot: number
): {
    newPosition: number;
    isDiagonal: boolean;
    landingAction: LandingHandler.LandingAction;
} {
    gameState.putPlayerInJail(playerSlot);
    gameState.state.doublesCount = 0;
    gameState.state.hasRolled = true;
    
    const newPosition = 0;
    gameState.setPlayerPosition(playerSlot, newPosition);
    
    return {
        newPosition,
        isDiagonal: true,
        landingAction: {
            type: 'go-to-jail',
            space: gameState.getBoardSpaceAtPosition(0),
            message: 'Doubles rolled 3 times - Go to Prison'
        }
    };
}

/**
 * Handle landing on "go to prison" space
 */
function handleGoToPrisonSpace(
    gameState: GalactopolyGameState,
    playerSlot: number,
    landedPosition: number
): {
    newPosition: number;
    isDiagonal: boolean;
    goToPrisonPosition: number;
    landingAction: LandingHandler.LandingAction;
} {
    gameState.putPlayerInJail(playerSlot);
    gameState.state.hasRolled = true;
    gameState.state.doublesCount = 0;
    
    const prisonPosition = 0;
    gameState.setPlayerPosition(playerSlot, prisonPosition);
    
    return {
        newPosition: prisonPosition,
        isDiagonal: true,
        goToPrisonPosition: landedPosition,
        landingAction: {
            type: 'go-to-jail',
            space: gameState.getBoardSpaceAtPosition(0)
        }
    };
}

/**
 * Handle normal movement and landing
 * newPosition is already calculated - this function just handles the landing logic
 */
function handleNormalMovement(
    gameState: GalactopolyGameState,
    playerSlot: number,
    roll: DiceRoll,
    oldPosition: number,
    newPosition: number
): {
    newPosition: number;
    passedHyperwarp: boolean;
    landingAction: LandingHandler.LandingAction;
} {
    const passedHyperwarp = wouldPassHyperwarp(oldPosition, roll.total);
    const landingAction = LandingHandler.handleLanding(gameState, playerSlot, newPosition, roll.total);
    landingAction.passedHyperwarp = passedHyperwarp;

    // Set hasRolled based on whether doubles were rolled
    if (!roll.isDoubles || gameState.state.doublesCount >= 3) {
        gameState.state.hasRolled = true;
    }

    return {
        newPosition,
        passedHyperwarp,
        landingAction
    };
}

/**
 * Handles player movement after dice roll
 */
function handlePlayerMovement(
    gameState: GalactopolyGameState,
    playerSlot: number,
    roll: DiceRoll,
    oldPosition: number
): {
    newPosition: number;
    isDiagonal: boolean;
    goToPrisonPosition: number | null;
    landingAction: LandingHandler.LandingAction | null;
    passedHyperwarp: boolean;
} {
    // Check for triple doubles (go to jail)
    if (DiceRoller.checkTripleDoubles(gameState, roll.isDoubles)) {
        const result = handleTripleDoubles(gameState, playerSlot);
        return {
            ...result,
            goToPrisonPosition: null,
            passedHyperwarp: false
        };
    }

    // Check if player will pass Hyperwarp
    const passedHyperwarp = wouldPassHyperwarp(oldPosition, roll.total);
    
    // Move player
    const newPosition = gameState.movePlayer(playerSlot, roll.total);

    // Handle "go to prison" space
    const space = gameState.getBoardSpaceAtPosition(newPosition);
    if (space?.type === 'go-to-prison') {
        const result = handleGoToPrisonSpace(gameState, playerSlot, newPosition);
        return {
            ...result,
            passedHyperwarp
        };
    }

    // Normal landing (player already moved, just handle landing)
    const result = handleNormalMovement(gameState, playerSlot, roll, oldPosition, newPosition);
    return {
        ...result,
        isDiagonal: false,
        goToPrisonPosition: null
    };
}

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as { playerId: string };

        // Validate and load game
        const validation = await validateAndLoadGame(gameId, platform, true, parseInt(body.playerId));
        if ('error' in validation) {
            return validation.error;
        }
        const { gameStorage, game, gameState, playerSlot } = validation;

        // Validate dice roll
        const rollValidation = validateDiceRoll(gameState, playerSlot);
        if (rollValidation) {
            return rollValidation;
        }

        // Roll dice
        const roll = DiceRoller.roll(gameState);
        gameState.state.lastDiceRoll = roll;

        const oldPosition = gameState.getPlayerPosition(playerSlot);
        const movementResult = handlePlayerMovement(gameState, playerSlot, roll, oldPosition);

        // Create movement replay(s)
        const movementReplays = [];
        if (movementResult.isDiagonal && movementResult.goToPrisonPosition !== null) {
            const replays = createGoToPrisonReplays(
                gameId!,
                playerSlot,
                oldPosition,
                movementResult.goToPrisonPosition,
                roll
            );
            movementReplays.push(...replays);
        } else {
            const replay = createMovementReplay(
                gameId!,
                playerSlot,
                oldPosition,
                movementResult.newPosition,
                movementResult.isDiagonal ? 0 : roll.total,
                movementResult.isDiagonal,
                roll
            );
            movementReplays.push(replay);
        }

        addReplayToState(gameState, movementReplays);

        // Process tax and lottery actions automatically
        const processedAction = processAutomaticLandingActions(
            gameState,
            playerSlot,
            movementResult.landingAction
        );
        const player = gameState.getPlayerBySlot(playerSlot);
        const playerEvents: ReturnType<typeof createPlayerEvent>[] = [];
        if (movementResult.landingAction?.type === 'go-to-jail' && player) {
            const reason = movementResult.goToPrisonPosition !== null
                ? ' (landed on Go to Interstellar Prison)'
                : ' (rolled three doubles)';
            playerEvents.push(
                createPlayerEvent(
                    playerSlot,
                    player.name,
                    player.token,
                    'jail-action',
                    `${formatPlayerNameForLog(player.name, playerSlot)} was sent to Interstellar Prison${reason}`
                )
            );
        }
        if (processedAction?.playerEvent) {
            playerEvents.push(processedAction.playerEvent);
        }
        if (roll.isDoubles && player) {
            playerEvents.push(
                createPlayerEvent(
                    playerSlot,
                    player.name,
                    player.token,
                    'roll-doubles',
                    `${formatPlayerNameForLog(player.name, playerSlot)} rolls doubles (${roll.die1} and ${roll.die2})`
                )
            );
        }

        // Save game state
        await saveGameState(game, gameState, gameStorage);

        // Notify via WebSocket
        await notifyGameUpdate(
            gameId!,
            game.gameState,
            movementResult.landingAction?.type,
            playerEvents.length > 0 ? playerEvents : undefined
        );

        return json({
            success: true,
            roll: {
                die1: roll.die1,
                die2: roll.die2,
                total: roll.total,
                isDoubles: roll.isDoubles
            },
            newPosition: gameState.getPlayerPosition(playerSlot),
            landingAction: movementResult.landingAction,
            passedHyperwarp: movementResult.passedHyperwarp,
            gameState: game.gameState
        });
    } catch (error) {
        return handleApiError(error, 'rolling dice');
    }
};
