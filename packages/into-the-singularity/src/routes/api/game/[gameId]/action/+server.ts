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
import { recordPolicyVote } from '$lib/game/policy/policyQueue';
import {
    areAllCompaniesBankrupt,
    getSingleNonBankruptCompanyId,
    getWinnerByNetWorth
} from '$lib/server/game/gameEndChecks';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const validPlatform = requirePlatform(platform);

        const { gameId } = params;
        const body = await request.json() as {
            action: 'budget_update' | 'rd_focus' | 'time_vote' | 'investment_order' | 'declare_bankruptcy' | 'policy_vote' | 'boot_vote';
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
        // Check if timeControl needs deserialization
        if (!(game.gameState.timeControl?.playerVotes instanceof Map)) {
            logger.info(`[Action] Deserializing game state - timeControl.playerVotes is not a Map, type: ${typeof game.gameState.timeControl?.playerVotes}`);
            const votesBeforeDeserialize = game.gameState.timeControl?.playerVotes;
            logger.info(`[Action] Votes before deserialize: ${JSON.stringify(votesBeforeDeserialize)}`);
            game.gameState = deserializeGameState(game.gameState);
            const votesAfterDeserialize = Array.from(game.gameState.timeControl.playerVotes.entries());
            logger.info(`[Action] Votes after deserialize: ${JSON.stringify(votesAfterDeserialize)}`);
        } else {
            const existingVotes = Array.from(game.gameState.timeControl.playerVotes.entries());
            logger.info(`[Action] Game loaded - action=${action}, playerId=${playerId}, existing votes in Map: ${JSON.stringify(existingVotes)}, votesSize=${game.gameState.timeControl.playerVotes.size}, game.players=${game.players.length}`);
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

        // If this player was marked away (e.g. they had disconnected), clear away state now that they are acting
        const macro = game.gameState.macro;
        if (macro?.awayPlayerId === playerId) {
            macro.awayPlayerId = null;
            macro.awayPlayerName = null;
            macro.awaySince = undefined;
            macro.bootVotes = new Set<string>();
        }

        // Handle different actions
        switch (action) {
            case 'budget_update':
                if (company.status !== 'active') {
                    return json({ error: 'Company is not active' }, { status: 403 });
                }
                company.weeklyBudget = data as WeeklyBudget;
                break;

            case 'rd_focus':
                if (company.status !== 'active') {
                    return json({ error: 'Company is not active' }, { status: 403 });
                }
                const milestoneId = (data as { milestoneId?: string | null })?.milestoneId ?? null;
                company.techState.rdFocus = milestoneId && typeof milestoneId === 'string' ? milestoneId : null;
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
                
                // Log before setting vote
                const votesBefore = Array.from(game.gameState.timeControl.playerVotes.entries());
                logger.info(`[Action] Before setting vote: playerId=${playerId}, rate=${rate}, existingVotes=${JSON.stringify(votesBefore)}, votesSize=${game.gameState.timeControl.playerVotes.size}`);
                
                game.gameState.timeControl.setPlayerVote(playerId, rate);
                company.timeVote = rate;
                
                // Log after setting vote
                const votesAfter = Array.from(game.gameState.timeControl.playerVotes.entries());
                logger.info(`[Action] After setting vote: votes=${JSON.stringify(votesAfter)}, votesSize=${game.gameState.timeControl.playerVotes.size}`);
                
                // Get human player IDs (exclude AI players from time rate calculation)
                const humanPlayerIds = new Set(
                    game.players.filter(p => !p.isAI).map(p => p.playerId)
                );
                
                logger.info(`[Action] game.players=${game.players.length}, humanPlayerIds=[${Array.from(humanPlayerIds)}]`);
                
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

            case 'policy_vote': {
                const playerRecord = game.players.find((p) => p.playerId === playerId);
                if (playerRecord?.isAI) {
                    return json({ error: 'Only human players may vote on policy decisions' }, { status: 403 });
                }
                if (company.status !== 'active') {
                    return json({ error: 'Company is not active' }, { status: 403 });
                }
                const { questionId, vote, lobbyDollars } = data as {
                    questionId: string;
                    vote: 'yes' | 'no';
                    lobbyDollars: number;
                };
                if (!questionId || !vote || typeof lobbyDollars !== 'number') {
                    return json({ error: 'Invalid policy vote data' }, { status: 400 });
                }
                if (vote !== 'yes' && vote !== 'no') {
                    return json({ error: 'Vote must be yes or no' }, { status: 400 });
                }
                const maxLobby = Math.min(Math.floor(company.cash * 0.5), 10_000_000);
                if (lobbyDollars > maxLobby) {
                    return json({ error: 'Lobby amount cannot exceed 50% of available funds' }, { status: 400 });
                }

                if (!(game.gameState.macro.policyDecisions instanceof Map)) {
                    game.gameState = deserializeGameState(game.gameState);
                }
                if (!game.gameState.macro.pendingPolicyQuestions) {
                    game.gameState.macro.pendingPolicyQuestions = [];
                }

                const error = recordPolicyVote(
                    game.gameState.macro,
                    questionId,
                    playerId,
                    vote,
                    lobbyDollars
                );
                if (error) {
                    return json({ error }, { status: 400 });
                }

                company.cash -= lobbyDollars;
                break;
            }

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

            case 'boot_vote': {
                if (company.status !== 'active') {
                    return json({ error: 'Only active players can vote to boot' }, { status: 403 });
                }
                const macro = game.gameState.macro;
                const awayPlayerId = macro?.awayPlayerId;
                if (!awayPlayerId) {
                    return json({ error: 'No player is currently away to boot' }, { status: 400 });
                }
                if (awayPlayerId === playerId) {
                    return json({ error: 'You cannot vote to boot yourself' }, { status: 400 });
                }
                if (!macro.bootVotes) {
                    macro.bootVotes = new Set<string>();
                }
                macro.bootVotes.add(playerId);

                const humanPlayers = game.players.filter((p) => !p.isAI);
                const humanCount = humanPlayers.length;
                const votersCount = humanCount - 1; // Exclude the away player
                const majority = Math.ceil(votersCount / 2);

                if (macro.bootVotes.size >= majority) {
                    const awayCompany = Array.from(game.gameState.companies.values()).find((c) => c.founderId === awayPlayerId);
                    if (awayCompany && awayCompany.status === 'active') {
                        if (!(game.gameState.timeControl?.removePlayerVote)) {
                            game.gameState = deserializeGameState(game.gameState);
                        }
                        awayCompany.status = 'bankrupt';
                        awayCompany.valuation = 0;
                        awayCompany.sharePrice = 0;
                        game.gameState.timeControl.removePlayerVote(awayPlayerId);
                        awayCompany.timeVote = 0;
                        const portfolioValue = calculatePortfolioValue(
                            awayCompany.portfolio,
                            game.gameState.macro,
                            game.gameState.companies
                        );
                        awayCompany.netWorth = awayCompany.cash + portfolioValue - awayCompany.totalDebt;
                        awayCompany.bankruptcyCause = {
                            type: 'player_action',
                            description: `You were voted out by other players after leaving the game.`,
                            details: { actionType: 'boot_vote', playerName: macro.awayPlayerName ?? 'Unknown' }
                        };
                    }
                    macro.awayPlayerId = null;
                    macro.awayPlayerName = null;
                    macro.awaySince = undefined;
                    macro.bootVotes = new Set<string>();
                }
                break;
            }

            default:
                return json({ error: 'Invalid action' }, { status: 400 });
        }

        // End game: all bankrupt (tie), end year reached, or last player standing
        const state = game.gameState;
        if (game.status === 'ACTIVE' && areAllCompaniesBankrupt(state.companies)) {
            game.status = 'COMPLETED';
            game.completedAt = Date.now();
            game.endReason = 'tie';
        }
        if (game.status === 'ACTIVE') {
            const endCondition = state.config?.endCondition;
            if (endCondition?.type === 'endYear' && state.config?.startDate != null) {
                const startDate = state.config.startDate;
                const startYear =
                    startDate instanceof Date ? startDate.getFullYear() : new Date(startDate as string).getFullYear();
                const gameYear = startYear + (state.macro?.yearsElapsed ?? 0);
                if (gameYear >= endCondition.year) {
                    const result = getWinnerByNetWorth(state.companies);
                    game.status = 'COMPLETED';
                    game.completedAt = Date.now();
                    game.endReason = 'end_year';
                    if ('winnerCompanyId' in result) {
                        game.winnerCompanyId = result.winnerCompanyId;
                    }
                }
            }
        }
        if (game.status === 'ACTIVE') {
            const winnerCompanyId = getSingleNonBankruptCompanyId(state.companies);
            if (winnerCompanyId !== null) {
                game.status = 'COMPLETED';
                game.completedAt = Date.now();
                game.winnerCompanyId = winnerCompanyId;
                game.endReason = 'last_standing';
            }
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
