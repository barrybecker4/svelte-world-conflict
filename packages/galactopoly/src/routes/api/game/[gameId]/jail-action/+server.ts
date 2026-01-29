/**
 * Jail action endpoint
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GalactopolyGameState } from '$lib/game/state/GalactopolyGameState';
import { JailManager } from '$lib/game/mechanics/JailManager';
import { LandingHandler } from '$lib/game/mechanics/LandingHandler';
import { wouldPassHyperwarp } from '$lib/game/constants/movementOrder';
import { validateAndLoadGame, saveGameState, notifyGameUpdate, createPlayerEvent, handleApiError } from '$lib/server/api-utils';
import { formatPlayerNameForLog } from '$lib/utils/logMessageUtils';
import { createMovementReplay, createGoToPrisonReplays, addReplayToState, type DiceRoll } from '$lib/server/movementReplayUtils';
import { processAutomaticLandingActions } from '$lib/server/landingActionUtils';

/**
 * Executes jail action and returns result
 */
function executeJailAction(
    gameState: GalactopolyGameState,
    playerSlot: number,
    action: 'pay' | 'use-card' | 'roll-doubles'
): { result: ReturnType<typeof JailManager.payToGetOut | typeof JailManager.useGetOutOfJailCard | typeof JailManager.rollDoubles>; error?: Response } {
    let result;
    if (action === 'pay') {
        result = JailManager.payToGetOut(gameState, playerSlot);
    } else if (action === 'use-card') {
        result = JailManager.useGetOutOfJailCard(gameState, playerSlot);
        // Use card doesn't require movement - player can roll normally on next turn
        gameState.state.hasRolled = false; // Allow them to roll after using card
    } else if (action === 'roll-doubles') {
        result = JailManager.rollDoubles(gameState, playerSlot);
    } else {
        return { result: { success: false, error: 'Invalid jail action' }, error: json({ error: 'Invalid jail action' }, { status: 400 }) };
    }

    // For roll-doubles, even if they didn't roll doubles, it's still a valid action
    // (they just didn't get out of jail). Only return error for actual errors.
    if (!result.success && result.error) {
        return { result, error: json({ error: result.error }, { status: 400 }) };
    }

    return { result };
}

/**
 * Handle landing on "go to prison" space after getting out of jail
 */
function handlePostJailGoToPrison(
    gameState: GalactopolyGameState,
    playerSlot: number,
    oldPosition: number,
    landedPosition: number,
    gameId: string,
    roll: DiceRoll,
    passedHyperwarp: boolean
): {
    landingAction: LandingHandler.LandingAction;
    movementReplays: ReturnType<typeof createGoToPrisonReplays>[];
    passedHyperwarp: boolean;
} {
    gameState.putPlayerInJail(playerSlot);
    gameState.state.hasRolled = true;
    gameState.state.doublesCount = 0;
    
    const prisonPosition = 0;
    gameState.setPlayerPosition(playerSlot, prisonPosition);
    
    const movementReplays = createGoToPrisonReplays(
        gameId,
        playerSlot,
        oldPosition,
        landedPosition,
        roll
    );
    
    return {
        landingAction: {
            type: 'go-to-jail',
            space: gameState.getBoardSpaceAtPosition(0)
        },
        movementReplays,
        passedHyperwarp
    };
}

/**
 * Handle normal landing after getting out of jail
 */
function handlePostJailNormalLanding(
    gameState: GalactopolyGameState,
    playerSlot: number,
    oldPosition: number,
    newPosition: number,
    gameId: string,
    roll: DiceRoll,
    passedHyperwarp: boolean
): {
    landingAction: LandingHandler.LandingAction;
    movementReplays: ReturnType<typeof createMovementReplay>[];
    passedHyperwarp: boolean;
} {
    const landingAction = LandingHandler.handleLanding(gameState, playerSlot, newPosition, roll.total);
    landingAction.passedHyperwarp = passedHyperwarp;
    
    // When rolling doubles to get out of jail, turn ends immediately after moving
    gameState.state.hasRolled = true;
    
    const movementReplay = createMovementReplay(
        gameId,
        playerSlot,
        oldPosition,
        newPosition,
        roll.total,
        false,
        roll
    );
    
    return {
        landingAction,
        movementReplays: [movementReplay],
        passedHyperwarp
    };
}

/**
 * Handles movement after getting out of jail
 */
function handlePostJailMovement(
    gameState: GalactopolyGameState,
    playerSlot: number,
    roll: DiceRoll,
    gameId: string
): {
    landingAction: LandingHandler.LandingAction | null;
    movementReplays: ReturnType<typeof createMovementReplay | typeof createGoToPrisonReplays>[];
    passedHyperwarp: boolean;
} {
    const oldPosition = gameState.getPlayerPosition(playerSlot);
    const passedHyperwarp = wouldPassHyperwarp(oldPosition, roll.total);
    const newPosition = gameState.movePlayer(playerSlot, roll.total);
    
    const space = gameState.getBoardSpaceAtPosition(newPosition);
    if (space?.type === 'go-to-prison') {
        return handlePostJailGoToPrison(
            gameState,
            playerSlot,
            oldPosition,
            newPosition,
            gameId,
            roll,
            passedHyperwarp
        );
    }
    
    return handlePostJailNormalLanding(
        gameState,
        playerSlot,
        oldPosition,
        newPosition,
        gameId,
        roll,
        passedHyperwarp
    );
}

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as { 
            playerId: string; 
            action: 'pay' | 'use-card' | 'roll-doubles' 
        };

        // Validate and load game
        const validation = await validateAndLoadGame(gameId, platform, true, parseInt(body.playerId));
        if ('error' in validation) {
            return validation.error;
        }
        const { gameStorage, game, gameState, playerSlot } = validation;

        const player = gameState.getPlayerBySlot(playerSlot);

        // Execute jail action
        const jailResult = executeJailAction(gameState, playerSlot, body.action);
        if (jailResult.error) {
            return jailResult.error;
        }

        const stillInJail = gameState.isPlayerInJail(playerSlot);
        const success = body.action === 'roll-doubles' ? !stillInJail : true;

        // Handle movement and landing if player got out of jail and has a roll
        let landingAction: LandingHandler.LandingAction | null = null;
        let movementReplays: ReturnType<typeof createMovementReplay>[] = [];
        let passedHyperwarp = false;
        let additionalPlayerEvent: ReturnType<typeof createPlayerEvent> | undefined = undefined;
        let sentToPrisonAfterJailEvent: ReturnType<typeof createPlayerEvent> | undefined = undefined;

        if (!stillInJail && jailResult.result.roll) {
            // Player got out of jail and has a roll - move them immediately
            const movementResult = handlePostJailMovement(
                gameState,
                playerSlot,
                jailResult.result.roll,
                gameId!
            );
            landingAction = movementResult.landingAction;
            movementReplays = movementResult.movementReplays;
            passedHyperwarp = movementResult.passedHyperwarp;

            if (landingAction?.type === 'go-to-jail' && player) {
                sentToPrisonAfterJailEvent = createPlayerEvent(
                    playerSlot,
                    player.name,
                    player.token,
                    'jail-action',
                    `${formatPlayerNameForLog(player.name, playerSlot)} was sent to Interstellar Prison (landed on Go to Interstellar Prison)`
                );
            }

            addReplayToState(gameState, movementReplays);

            // Process tax and lottery actions automatically
            const processedAction = processAutomaticLandingActions(
                gameState,
                playerSlot,
                landingAction
            );
            additionalPlayerEvent = processedAction?.playerEvent;
        }

        // Save game state
        await saveGameState(game, gameState, gameStorage);

        // Create main player event
        const rollResult = jailResult.result as { isDoubles?: boolean; forcedPayment?: boolean; roll?: { total: number } };
        const jailRollMessage =
            rollResult.forcedPayment && rollResult.roll
                ? `${formatPlayerNameForLog(player.name, playerSlot)} failed to roll doubles on third try. They pay $50 and move ${rollResult.roll.total}`
                : success
                    ? `${formatPlayerNameForLog(player.name, playerSlot)} rolls doubles and gets out of jail`
                    : `${formatPlayerNameForLog(player.name, playerSlot)} attempts to roll doubles`;
        const playerEvent = player
            ? createPlayerEvent(
                playerSlot,
                player.name,
                player.token,
                'jail-action',
                body.action === 'pay'
                    ? `${formatPlayerNameForLog(player.name, playerSlot)} pays 50 credits to get out of jail`
                    : body.action === 'use-card'
                      ? `${formatPlayerNameForLog(player.name, playerSlot)} uses a Get Out of Jail Free card`
                      : jailRollMessage
            )
            : undefined;

        // Collect all player events (order: try, outcome, sent back to prison if any, landing)
        const tryActionLabel = body.action === 'pay' ? 'paying fine' : body.action === 'use-card' ? 'using card' : 'rolling dice';
        const playerEvents = [];
        if (player) {
            playerEvents.push(
                createPlayerEvent(
                    playerSlot,
                    player.name,
                    player.token,
                    'jail-action',
                    `${formatPlayerNameForLog(player.name, playerSlot)} tries to get out of prison (${tryActionLabel})`
                )
            );
        }
        if (playerEvent) {
            playerEvents.push(playerEvent);
        }
        if (!stillInJail && player) {
            playerEvents.push(
                createPlayerEvent(
                    playerSlot,
                    player.name,
                    player.token,
                    'jail-action',
                    `${formatPlayerNameForLog(player.name, playerSlot)} successfully got out of prison (${tryActionLabel})`
                )
            );
        }
        if (sentToPrisonAfterJailEvent) {
            playerEvents.push(sentToPrisonAfterJailEvent);
        }
        if (additionalPlayerEvent) {
            playerEvents.push(additionalPlayerEvent);
        }

        // Notify via WebSocket
        await notifyGameUpdate(
            gameId!,
            game.gameState,
            landingAction?.type || 'jail-action',
            playerEvents.length > 0 ? playerEvents : undefined
        );

        return json({
            success: true,
            isDoubles: (jailResult.result as any).isDoubles || false,
            stillInJail,
            gameState: game.gameState,
            playerEvent: playerEvents.length > 0 ? playerEvents : undefined,
            landingAction,
            passedHyperwarp
        });
    } catch (error) {
        return handleApiError(error, 'executing jail action');
    }
};
