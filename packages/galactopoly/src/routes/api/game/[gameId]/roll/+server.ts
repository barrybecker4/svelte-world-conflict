/**
 * Roll dice endpoint
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { GalactopolyGameState } from '$lib/game/state/GalactopolyGameState';
import { DiceRoller } from '$lib/game/mechanics/DiceRoller';
import { TurnManager } from '$lib/game/mechanics/TurnManager';
import { LandingHandler } from '$lib/game/mechanics/LandingHandler';
import { WebSocketNotifications } from '$lib/server/websocket/WebSocketNotifier';
import { wouldPassHyperwarp } from '$lib/game/constants/movementOrder';
import { logger } from 'multiplayer-framework/shared';
import type { MovementReplay } from '$lib/game/entities/gameTypes';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as { playerId: string };

        if (!gameId) {
            return json({ error: 'Game ID is required' }, { status: 400 });
        }

        const gameStorage = GameStorage.create(platform!);
        const game = await gameStorage.getGame(gameId);

        if (!game || !game.gameState) {
            return json({ error: 'Game not found' }, { status: 404 });
        }

        const gameState = GalactopolyGameState.fromJSON(game.gameState);
        const playerSlot = parseInt(body.playerId);

        // Validate turn
        if (gameState.currentPlayerSlot !== playerSlot) {
            return json({ error: 'Not your turn' }, { status: 400 });
        }

        // Allow rolling again if doubles were rolled (unless 3 doubles = jail)
        const canRollAgain = gameState.state.lastDiceRoll?.isDoubles &&
                            gameState.state.doublesCount > 0 &&
                            gameState.state.doublesCount < 3;

        if (gameState.state.hasRolled && !canRollAgain) {
            return json({ error: 'Already rolled this turn' }, { status: 400 });
        }

        // Check if in jail
        if (gameState.isPlayerInJail(playerSlot)) {
            return json({ error: 'Player is in jail. Use jail action endpoint.' }, { status: 400 });
        }

        // Roll dice
        const roll = DiceRoller.roll(gameState);
        gameState.state.lastDiceRoll = roll;

        let landingAction: LandingHandler.LandingAction | null = null;
        let passedHyperwarp = false;
        const oldPosition = gameState.getPlayerPosition(playerSlot);
        let newPosition = oldPosition;
        let isDiagonal = false;
        let goToPrisonPosition: number | null = null; // Store the "go to prison" space position when landing on it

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

        // Create movement replay(s)
        // When landing on "go to prison", create two replays:
        // 1. Stepwise movement from starting position to "go to prison" space (position 30)
        // 2. Diagonal movement from "go to prison" to prison (position 0)
        const movementReplays: MovementReplay[] = [];

        if (isDiagonal && goToPrisonPosition !== null) {
            // First replay: Stepwise movement to "go to prison" space
            const stepwiseReplay: MovementReplay = {
                id: `movement-${gameId}-${Date.now()}-${playerSlot}-stepwise`,
                playerSlotIndex: playerSlot,
                fromPosition: oldPosition,
                toPosition: goToPrisonPosition, // Position 30 (go to prison space)
                spaces: roll.total,
                diceRoll: {
                    die1: roll.die1,
                    die2: roll.die2,
                    total: roll.total
                },
                isDiagonal: false,
                timestamp: Date.now()
            };

            // Second replay: Diagonal movement from "go to prison" to prison
            const diagonalReplay: MovementReplay = {
                id: `movement-${gameId}-${Date.now() + 1}-${playerSlot}-diagonal`,
                playerSlotIndex: playerSlot,
                fromPosition: goToPrisonPosition,
                toPosition: 0, // Prison
                spaces: 0,
                isDiagonal: true,
                timestamp: Date.now() + 1 // Slightly later timestamp to ensure proper ordering
            };

            movementReplays.push(stepwiseReplay, diagonalReplay);
        } else {
            // Normal movement replay
            const movementReplay: MovementReplay = {
                id: `movement-${gameId}-${Date.now()}-${playerSlot}`,
                playerSlotIndex: playerSlot,
                fromPosition: oldPosition,
                toPosition: newPosition,
                spaces: isDiagonal ? 0 : roll.total, // For diagonal moves, spaces is 0
                diceRoll: {
                    die1: roll.die1,
                    die2: roll.die2,
                    total: roll.total
                },
                isDiagonal,
                timestamp: Date.now()
            };
            movementReplays.push(movementReplay);
        }

        // Add to recent movement replays (limit to last 10)
        if (!gameState.state.recentMovementReplays) {
            gameState.state.recentMovementReplays = [];
        }
        for (const replay of movementReplays) {
            gameState.state.recentMovementReplays.push(replay);
        }
        if (gameState.state.recentMovementReplays.length > 10) {
            gameState.state.recentMovementReplays.shift();
        }

        // Save game state
        game.gameState = gameState.toJSON();
        game.lastUpdateAt = Date.now();
        await gameStorage.saveGame(game);

        // Notify via WebSocket
        try {
            await WebSocketNotifications.notifyGameUpdate(gameId, game.gameState);
        } catch (wsError) {
            logger.warn('WebSocket notification failed:', wsError);
        }

        return json({
            success: true,
            roll: {
                die1: roll.die1,
                die2: roll.die2,
                total: roll.total,
                isDoubles: roll.isDoubles
            },
            newPosition: gameState.getPlayerPosition(playerSlot),
            landingAction,
            passedHyperwarp,
            gameState: game.gameState
        });
    } catch (error) {
        logger.error('Error rolling dice:', error);
        return json(
            { error: error instanceof Error ? error.message : 'Failed to roll dice' },
            { status: 500 }
        );
    }
};

