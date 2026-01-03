/**
 * API route for game actions (budget updates, time votes, investment orders)
 */

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { WebSocketNotifications } from '$lib/server/websocket/WebSocketNotifications';
import { handleApiError } from '$lib/server/api-utils';
import type { WeeklyBudget, InvestmentOrder } from '$lib/game/types';
import { logger } from 'multiplayer-framework/shared';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        if (!platform) {
            return json({ error: 'Platform not available' }, { status: 500 });
        }

        const { gameId } = params;
        const body = await request.json() as {
            action: 'budget_update' | 'time_vote' | 'investment_order';
            playerId: string;
            data: any;
        };

        const { action, playerId, data } = body;

        const storage = GameStorage.create(platform);
        const game = await storage.getGame(gameId);

        if (!game || !game.gameState) {
            return json({ error: 'Game not found' }, { status: 404 });
        }

        // Find player's company
        const playerRecord = game.players.find(p => p.playerId === playerId);
        if (!playerRecord) {
            return json({ error: 'Player not found' }, { status: 404 });
        }

        const company = game.gameState.companies.get(playerRecord.companyId);
        if (!company) {
            return json({ error: 'Company not found' }, { status: 404 });
        }

        // Handle different actions
        switch (action) {
            case 'budget_update':
                company.weeklyBudget = data as WeeklyBudget;
                break;
            
            case 'time_vote':
                const rate = data.rate as number;
                if (rate < 0 || rate > 10) {
                    return json({ error: 'Time vote must be between 0 and 10' }, { status: 400 });
                }
                // Use playerId for time votes (not companyId)
                game.gameState.timeControl.setPlayerVote(playerId, rate);
                company.timeVote = rate;
                break;
            
            case 'investment_order':
                const order = data as InvestmentOrder;
                company.weeklyBudget.investmentOrders.push(order);
                break;
            
            default:
                return json({ error: 'Invalid action' }, { status: 400 });
        }

        await storage.saveGame(game);

        // Notify clients
        await WebSocketNotifications.gameUpdate(game);

        logger.info(`Action ${action} executed by player ${playerId} in game ${gameId}`);

        return json({ success: true });
    } catch (error) {
        return handleApiError(error, 'executing action', { gameId: params.gameId, platform });
    }
};

