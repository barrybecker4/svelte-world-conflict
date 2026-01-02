/**
 * Jail action endpoint
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { GalactopolyGameState } from '$lib/game/state/GalactopolyGameState';
import { JailManager } from '$lib/game/mechanics/JailManager';
import { LandingHandler } from '$lib/game/mechanics/LandingHandler';
import { TaxManager } from '$lib/game/mechanics/TaxManager';
import { WebSocketNotifications } from '$lib/server/websocket/WebSocketNotifier';
import { wouldPassHyperwarp } from '$lib/game/constants/movementOrder';
import { formatCredits } from '$lib/utils/formatUtils';
import { logger } from 'multiplayer-framework/shared';
import type { MovementReplay } from '$lib/game/entities/gameTypes';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as { 
            playerId: string; 
            action: 'pay' | 'use-card' | 'roll-doubles' 
        };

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

        // Execute jail action
        let result;
        if (body.action === 'pay') {
            result = JailManager.payToGetOut(gameState, playerSlot);
        } else if (body.action === 'use-card') {
            result = JailManager.useGetOutOfJailCard(gameState, playerSlot);
            // Use card doesn't require movement - player can roll normally on next turn
            gameState.state.hasRolled = false; // Allow them to roll after using card
        } else if (body.action === 'roll-doubles') {
            result = JailManager.rollDoubles(gameState, playerSlot);
        } else {
            return json({ error: 'Invalid jail action' }, { status: 400 });
        }

        // For roll-doubles, even if they didn't roll doubles, it's still a valid action
        // (they just didn't get out of jail). Only return error for actual errors.
        if (!result.success && result.error) {
            return json({ error: result.error }, { status: 400 });
        }

        const player = gameState.getPlayerBySlot(playerSlot);
        const stillInJail = gameState.isPlayerInJail(playerSlot);
        const success = body.action === 'roll-doubles' ? !stillInJail : true;
        
        // Handle movement and landing if player got out of jail and has a roll
        let landingAction: LandingHandler.LandingAction | null = null;
        let movementReplays: MovementReplay[] = [];
        let passedHyperwarp = false;
        let additionalPlayerEvent: any = undefined;

        if (!stillInJail && result.roll) {
            // Player got out of jail and has a roll - move them immediately
            const roll = result.roll;
            const oldPosition = gameState.getPlayerPosition(playerSlot);
            let newPosition = oldPosition;
            let isDiagonal = false;
            let goToPrisonPosition: number | null = null;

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
                // Turn ends immediately when going to jail
                gameState.state.hasRolled = true;
                gameState.state.doublesCount = 0;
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

            // Create movement replay(s)
            if (isDiagonal && goToPrisonPosition !== null) {
                // First replay: Stepwise movement to "go to prison" space
                const stepwiseReplay: MovementReplay = {
                    id: `movement-${gameId}-${Date.now()}-${playerSlot}-stepwise`,
                    playerSlotIndex: playerSlot,
                    fromPosition: oldPosition,
                    toPosition: goToPrisonPosition,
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
                    toPosition: 0,
                    spaces: 0,
                    isDiagonal: true,
                    timestamp: Date.now() + 1
                };

                movementReplays.push(stepwiseReplay, diagonalReplay);
            } else {
                // Normal movement replay
                const movementReplay: MovementReplay = {
                    id: `movement-${gameId}-${Date.now()}-${playerSlot}`,
                    playerSlotIndex: playerSlot,
                    fromPosition: oldPosition,
                    toPosition: newPosition,
                    spaces: isDiagonal ? 0 : roll.total,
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

            // Process tax and lottery actions automatically
            if (landingAction?.type === 'tax' && landingAction.space) {
                const spaceType = landingAction.space.type;
                let taxResult: { success: boolean; amount: number; error?: string };
                let taxType: 'wealth-tax' | 'luxury-tax';

                if (spaceType === 'wealth-tax') {
                    taxType = 'wealth-tax';
                    taxResult = TaxManager.payWealthTax(gameState, playerSlot);
                } else if (spaceType === 'luxury-tax') {
                    taxType = 'luxury-tax';
                    taxResult = TaxManager.payLuxuryTax(gameState, playerSlot);
                } else {
                    taxResult = { success: false, amount: 0, error: 'Unknown tax type' };
                    taxType = 'wealth-tax';
                }

                if (taxResult.success && taxResult.amount > 0 && player) {
                    const taxName = taxType === 'wealth-tax' ? 'Wealth Tax' : 'Luxury Tax';
                    additionalPlayerEvent = {
                        id: `pe-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
                        timestamp: Date.now(),
                        playerSlotIndex: playerSlot,
                        playerName: player.name,
                        playerToken: player.token,
                        eventType: 'pay-tax' as const,
                        message: `<strong>${player.name}</strong> pays ${formatCredits(taxResult.amount)} credits in ${taxName}`
                    };
                }
            } else if (landingAction?.type === 'lottery' && player) {
                const payout = gameState.state.settings.fixedLotteryPayout > 0
                    ? gameState.state.settings.fixedLotteryPayout
                    : gameState.state.lotteryPool;

                if (payout > 0) {
                    gameState.addCredits(playerSlot, payout);

                    if (gameState.state.settings.fixedLotteryPayout === 0) {
                        gameState.state.lotteryPool = 0;
                    }

                    additionalPlayerEvent = {
                        id: `pe-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
                        timestamp: Date.now(),
                        playerSlotIndex: playerSlot,
                        playerName: player.name,
                        playerToken: player.token,
                        eventType: 'lottery' as const,
                        message: `<strong>${player.name}</strong> collects ${formatCredits(payout)} credits from the Lottery`
                    };
                }
            }
        }

        // Save game state
        game.gameState = gameState.toJSON();
        game.lastUpdateAt = Date.now();
        await gameStorage.saveGame(game);

        const playerEvent = player
            ? {
                  id: `pe-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
                  timestamp: Date.now(),
                  playerSlotIndex: playerSlot,
                  playerName: player.name,
                  playerToken: player.token,
                  eventType: 'jail-action' as const,
                  message:
                      body.action === 'pay'
                          ? `<strong>${player.name}</strong> pays 50 credits to get out of jail`
                          : body.action === 'use-card'
                            ? `<strong>${player.name}</strong> uses a Get Out of Jail Free card`
                            : success
                              ? `<strong>${player.name}</strong> rolls doubles and gets out of jail`
                              : `<strong>${player.name}</strong> attempts to roll doubles`
              }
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
        try {
            await WebSocketNotifications.notifyGameUpdate(
                gameId,
                game.gameState,
                landingAction?.type || 'jail-action',
                playerEvents.length > 0 ? playerEvents : undefined
            );
        } catch (wsError) {
            logger.warn('WebSocket notification failed:', wsError);
        }

        return json({
            success: true,
            isDoubles: (result as any).isDoubles || false,
            stillInJail,
            gameState: game.gameState,
            playerEvent: playerEvents.length > 0 ? playerEvents : undefined,
            landingAction,
            passedHyperwarp
        });
    } catch (error) {
        logger.error('Error executing jail action:', error);
        return json(
            { error: error instanceof Error ? error.message : 'Failed to execute jail action' },
            { status: 500 }
        );
    }
};

