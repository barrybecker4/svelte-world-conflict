/**
 * API route for game actions (budget updates, time votes, investment orders, bankruptcy)
 */

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage, VersionConflictError } from '$lib/server/storage/GameStorage';
import { WebSocketNotifications } from '$lib/server/websocket/WebSocketNotifications';
import { handleApiError, requirePlatform } from '$lib/server/api-utils';
import type { WeeklyBudget, InvestmentOrder } from '$lib/game/types';
import { logger } from 'multiplayer-framework/shared';
import { deserializeGameState } from '$lib/game/gameStateDeserializer';
import { calculatePortfolioValue } from '$lib/game/investments';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const validPlatform = requirePlatform(platform);

        const { gameId } = params;
        const body = await request.json() as {
            action: 'budget_update' | 'time_vote' | 'investment_order' | 'declare_bankruptcy';
            playerId: string;
            data: any;
        };

        const { action, playerId, data } = body;

        const storage = GameStorage.create(validPlatform);
        const game = await storage.getGame(gameId);

        if (!game || !game.gameState) {
            return json({ error: 'Game not found' }, { status: 404 });
        }

        // Store expectedLastUpdateAt for optimistic locking
        const expectedLastUpdateAt = game.lastUpdateAt || 0;

        // Ensure gameState is properly deserialized (getGame should do this, but be defensive)
        if (!(game.gameState.timeControl?.playerVotes instanceof Map)) {
            game.gameState = deserializeGameState(game.gameState);
        }

        // Find player's company by matching founderId to playerId
        // Companies are stored with their id as the key, and have founderId matching playerId
        // Handle both Map and object formats (deserialized from storage)
        if (!(game.gameState.companies instanceof Map)) {
            game.gameState.companies = new Map(Object.entries(game.gameState.companies || {}));
        }
        
        let company = null;
        for (const c of game.gameState.companies.values()) {
            if (c.founderId === playerId) {
                company = c;
                break;
            }
        }
        
        if (!company) {
            return json({ error: 'Company not found' }, { status: 404 });
        }

        // Handle different actions
        switch (action) {
            case 'budget_update':
                if (company.status !== 'active') {
                    return json({ error: 'Company is not active' }, { status: 403 });
                }
                company.weeklyBudget = data as WeeklyBudget;
                break;

            case 'time_vote':
                if (company.status !== 'active') {
                    return json({ error: 'Company is not active' }, { status: 403 });
                }
                const rate = data.rate as number;
                if (rate < 0 || rate > 10) {
                    return json({ error: 'Time vote must be between 0 and 10' }, { status: 400 });
                }
                // Use playerId for time votes (not companyId)
                // Ensure timeControl is a proper TimeControlImpl instance
                if (!(game.gameState.timeControl?.setPlayerVote)) {
                    game.gameState = deserializeGameState(game.gameState);
                }
                game.gameState.timeControl.setPlayerVote(playerId, rate);
                company.timeVote = rate;
                
                // Get human player IDs (exclude AI players from time rate calculation)
                const humanPlayerIds = new Set(
                    game.players.filter(p => !p.isAI).map(p => p.playerId)
                );
                
                // Log for debugging
                const actualRate = game.gameState.timeControl.calculateActualRate(humanPlayerIds);
                logger.info(`[Action] Time vote set: playerId=${playerId}, rate=${rate}, actualRate=${actualRate}, votes=${game.gameState.timeControl.playerVotes.size}, humanPlayers=${humanPlayerIds.size}`);
                break;

            case 'investment_order':
                if (company.status !== 'active') {
                    return json({ error: 'Company is not active' }, { status: 403 });
                }
                const order = data as InvestmentOrder;
                company.weeklyBudget.investmentOrders.push(order);
                break;

            case 'declare_bankruptcy': {
                if (company.status === 'bankrupt') {
                    return json({ success: true });
                }

                // Ensure timeControl is a proper TimeControlImpl instance (needs removePlayerVote)
                if (!(game.gameState.timeControl?.removePlayerVote)) {
                    game.gameState = deserializeGameState(game.gameState);
                }

                company.status = 'bankrupt';
                company.valuation = 0;
                company.sharePrice = 0;

                // Remove the player's time vote so they no longer influence game speed.
                game.gameState.timeControl.removePlayerVote(playerId);
                company.timeVote = 0;

                // Update net worth to exclude valuation (company is bankrupt).
                const portfolioValue = calculatePortfolioValue(company.portfolio, game.gameState.macro, game.gameState.companies);
                company.netWorth = company.cash + portfolioValue - company.totalDebt;

                company.bankruptcyCause = {
                    type: 'player_action',
                    description: 'You declared bankruptcy and quit playing. You may continue watching the game as a spectator.',
                    details: { actionType: 'declare_bankruptcy' }
                };
                break;
            }

            default:
                return json({ error: 'Invalid action' }, { status: 400 });
        }

        // Save with optimistic locking
        try {
            await storage.saveGame(game, expectedLastUpdateAt);
        } catch (error) {
            // If version conflict, return error so client can retry
            if (error instanceof VersionConflictError) {
                return json({ 
                    error: 'Game was modified by another request. Please retry.',
                    code: 'VERSION_CONFLICT',
                    expectedLastUpdateAt: error.expectedLastUpdateAt,
                    actualLastUpdateAt: error.actualLastUpdateAt
                }, { status: 409 });
            }
            throw error;
        }

        // Notify clients (fire-and-forget to avoid blocking on large payloads)
        // Errors are already handled inside gameUpdate, so we don't need to await
        WebSocketNotifications.gameUpdate(game).catch(err => {
            // Only log if it's not a timeout/connection error (those are expected for large payloads)
            if (!(err instanceof Error && (err.name === 'AbortError' || err.message.includes('fetch failed')))) {
                logger.error(`Unexpected error in notification for game ${gameId}:`, err);
            }
        });

        logger.info(`Action ${action} executed by player ${playerId} in game ${gameId}`);

        return json({ success: true });
    } catch (error) {
        return handleApiError(error, 'executing action', { gameId: params.gameId, platform });
    }
};
