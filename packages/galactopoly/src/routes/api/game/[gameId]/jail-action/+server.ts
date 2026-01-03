/**
 * Jail action endpoint
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GalactopolyGameState } from '$lib/game/state/GalactopolyGameState';
import { JailManager } from '$lib/game/mechanics/JailManager';
import { LandingHandler } from '$lib/game/mechanics/LandingHandler';
import { wouldPassHyperwarp } from '$lib/game/constants/movementOrder';
import { logger } from 'multiplayer-framework/shared';
import { validateAndLoadGame, saveGameState, notifyGameUpdate, createPlayerEvent, handleApiError } from '$lib/server/api-utils';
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
    let newPosition = oldPosition;
    let isDiagonal = false;
    let goToPrisonPosition: number | null = null;
    let passedHyperwarp = false;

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
        const landingAction: LandingHandler.LandingAction = {
            type: 'go-to-jail',
            space: gameState.getBoardSpaceAtPosition(0)
        };
        // Turn ends immediately when going to jail
        gameState.state.hasRolled = true;
        gameState.state.doublesCount = 0;

        // Create movement replays
        const movementReplays = createGoToPrisonReplays(
            gameId,
            playerSlot,
            oldPosition,
            goToPrisonPosition,
            roll
        );

        return { landingAction, movementReplays, passedHyperwarp };
    } else {
        // Handle landing on space
        const landingAction = LandingHandler.handleLanding(gameState, playerSlot, newPosition, roll.total);
        landingAction.passedHyperwarp = passedHyperwarp;

        // Set hasRolled based on whether doubles were rolled
        // If doubles and not 3rd doubles, player can roll again (hasRolled stays false)
        // Otherwise, turn is done (hasRolled = true)
        if (!roll.isDoubles || gameState.state.doublesCount >= 3) {
            gameState.state.hasRolled = true;
        }

        // Create movement replay
        const movementReplay = createMovementReplay(
            gameId,
            playerSlot,
            oldPosition,
            newPosition,
            roll.total,
            false,
            roll
        );

        return { landingAction, movementReplays: [movementReplay], passedHyperwarp };
    }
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

        // Execute jail action
        const jailResult = executeJailAction(gameState, playerSlot, body.action);
        if (jailResult.error) {
            return jailResult.error;
        }

        const player = gameState.getPlayerBySlot(playerSlot);
        const stillInJail = gameState.isPlayerInJail(playerSlot);
        const success = body.action === 'roll-doubles' ? !stillInJail : true;
        
        // Handle movement and landing if player got out of jail and has a roll
        let landingAction: LandingHandler.LandingAction | null = null;
        let movementReplays: ReturnType<typeof createMovementReplay>[] = [];
        let passedHyperwarp = false;
        let additionalPlayerEvent: ReturnType<typeof createPlayerEvent> | undefined = undefined;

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
        const playerEvent = player
            ? createPlayerEvent(
                playerSlot,
                player.name,
                player.token,
                'jail-action',
                body.action === 'pay'
                    ? `<strong>${player.name}</strong> pays 50 credits to get out of jail`
                    : body.action === 'use-card'
                      ? `<strong>${player.name}</strong> uses a Get Out of Jail Free card`
                      : success
                        ? `<strong>${player.name}</strong> rolls doubles and gets out of jail`
                        : `<strong>${player.name}</strong> attempts to roll doubles`
            )
            : undefined;

        // Collect all player events
        const playerEvents = [];
        if (playerEvent) {
            playerEvents.push(playerEvent);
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
