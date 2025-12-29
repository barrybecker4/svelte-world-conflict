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

        // Check for triple doubles (go to jail)
        if (DiceRoller.checkTripleDoubles(gameState, roll.isDoubles)) {
            gameState.putPlayerInJail(playerSlot);
            gameState.state.doublesCount = 0;
            gameState.state.hasRolled = true; // Turn ends after 3 doubles
            // Player goes to jail (position 0)
            gameState.setPlayerPosition(playerSlot, 0);
            landingAction = {
                type: 'go-to-jail',
                space: gameState.getBoardSpaceAtPosition(0)
            };
        } else {
            // Check if player will pass Hyperwarp
            if (wouldPassHyperwarp(oldPosition, roll.total)) {
                passedHyperwarp = true;
            }

            // Move player
            const newPosition = gameState.movePlayer(playerSlot, roll.total);
            
            // Handle "go to prison" space
            const space = gameState.getBoardSpaceAtPosition(newPosition);
            if (space?.type === 'go-to-prison') {
                gameState.putPlayerInJail(playerSlot);
                gameState.setPlayerPosition(playerSlot, 0);
                landingAction = {
                    type: 'go-to-jail',
                    space: gameState.getBoardSpaceAtPosition(0)
                };
            } else {
                // Handle landing on space
                landingAction = LandingHandler.handleLanding(gameState, playerSlot, newPosition, roll.total);
                landingAction.passedHyperwarp = passedHyperwarp;
            }
            
            // Set hasRolled based on whether doubles were rolled
            // If doubles and not 3rd doubles, player can roll again (hasRolled stays false)
            // Otherwise, turn is done (hasRolled = true)
            if (!roll.isDoubles || gameState.state.doublesCount >= 3) {
                gameState.state.hasRolled = true;
            }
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

