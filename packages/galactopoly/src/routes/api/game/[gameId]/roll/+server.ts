/**
 * Roll dice endpoint
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GalactopolyGameState } from '$lib/game/state/GalactopolyGameState';
import { DiceRoller } from '$lib/game/mechanics/DiceRoller';
import { LandingHandler } from '$lib/game/mechanics/LandingHandler';
import { wouldPassHyperwarp } from '$lib/game/constants/movementOrder';
import { logger } from 'multiplayer-framework/shared';
import { validateAndLoadGame, saveGameState, notifyGameUpdate, handleApiError } from '$lib/server/api-utils';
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
    let landingAction: LandingHandler.LandingAction | null = null;
    let passedHyperwarp = false;
    let newPosition = oldPosition;
    let isDiagonal = false;
    let goToPrisonPosition: number | null = null;

    // Check for triple doubles (go to jail)
    if (DiceRoller.checkTripleDoubles(gameState, roll.isDoubles)) {
        gameState.putPlayerInJail(playerSlot);
        gameState.state.doublesCount = 0;
        gameState.state.hasRolled = true; // Turn ends after 3 doubles
        // Player goes to jail (position 0)
        newPosition = 0;
        gameState.setPlayerPosition(playerSlot, newPosition);
        isDiagonal = true; // Diagonal move to prison
        const player = gameState.getPlayerBySlot(playerSlot);
        const playerName = player?.name || `Player ${playerSlot + 1}`;
        landingAction = {
            type: 'go-to-jail',
            space: gameState.getBoardSpaceAtPosition(0),
            message: 'Doubles rolled 3 times - Go to Prison'
        };
    } else {
        // Check if player will pass Hyperwarp
        if (wouldPassHyperwarp(oldPosition, roll.total)) {
            passedHyperwarp = true;
        }

        // Move player
        newPosition = gameState.movePlayer(playerSlot, roll.total);

        // Handle "go to prison" space
        const space = gameState.getBoardSpaceAtPosition(newPosition);
        if (space?.type === 'go-to-prison') {
            // Store the "go to prison" position before we move to prison
            goToPrisonPosition = newPosition;
            gameState.putPlayerInJail(playerSlot);
            const prisonPosition = 0;
            gameState.setPlayerPosition(playerSlot, prisonPosition);
            isDiagonal = true; // Diagonal move to prison
            newPosition = prisonPosition;
            landingAction = {
                type: 'go-to-jail',
                space: gameState.getBoardSpaceAtPosition(0)
            };
            // Turn ends immediately when going to jail, regardless of doubles
            gameState.state.hasRolled = true;
            gameState.state.doublesCount = 0; // Reset doubles count so turn can end
        } else {
            // Handle landing on space
            landingAction = LandingHandler.handleLanding(gameState, playerSlot, newPosition, roll.total);
            landingAction.passedHyperwarp = passedHyperwarp;

            // Set hasRolled based on whether doubles were rolled
            // If doubles and not 3rd doubles, player can roll again (hasRolled stays false)
            // Otherwise, turn is done (hasRolled = true)
            if (!roll.isDoubles || gameState.state.doublesCount >= 3) {
                gameState.state.hasRolled = true;
            }
        }
    }

    return {
        newPosition,
        isDiagonal,
        goToPrisonPosition,
        landingAction,
        passedHyperwarp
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
        const playerEvent = processedAction?.playerEvent;

        // Save game state
        await saveGameState(game, gameState, gameStorage);

        // Notify via WebSocket
        await notifyGameUpdate(
            gameId!,
            game.gameState,
            movementResult.landingAction?.type,
            playerEvent ? [playerEvent] : undefined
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
