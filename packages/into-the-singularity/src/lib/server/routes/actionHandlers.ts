/**
 * Server-side handlers for game actions (budget, time vote, policy, bankruptcy, etc.)
 * Extracted from API route for maintainability.
 */

import { v4 as uuidv4 } from 'uuid';
import { deserializeGameState } from '$lib/game/state/gameStateDeserializer';
import { calculatePortfolioValue, executeImmediateAssetTrade } from '$lib/game/market/investments';
import { recordPolicyVote } from '$lib/game/policy/policyQueue';
import { appendEvent } from '$lib/game/utils/eventLogUtils';
import { applyGameEndChecks } from '$lib/server/game/gameEndChecks';
import type { Company, GameRecord, WeeklyBudget, InvestmentOrder } from '$lib/game/types';

const MIN_SHARES_OUTSTANDING = 100_000;

export type ActionType =
    | 'budget_update'
    | 'rd_focus'
    | 'time_vote'
    | 'investment_order'
    | 'asset_trade'
    | 'declare_bankruptcy'
    | 'policy_vote'
    | 'boot_vote'
    | 'stock_buyback';

export interface ActionContext {
    game: GameRecord;
    playerId: string;
    action: ActionType;
    data: unknown;
}

/**
 * Ensure game state is deserialized (Map instances, etc.)
 */
function ensureDeserialized(game: GameRecord): void {
    const gs = game.gameState;
    if (!gs) return;
    if (!(gs.timeControl?.playerVotes instanceof Map)) {
        game.gameState = deserializeGameState(gs);
    }
    const state = game.gameState!;
    if (!(state.companies instanceof Map)) {
        state.companies = new Map(Object.entries(state.companies || {}));
    }
}

/**
 * Find player's company by founderId
 */
function findCompanyByPlayerId(game: GameRecord, playerId: string): Company | null {
    for (const c of game.gameState!.companies!.values()) {
        if (c.founderId === playerId) return c;
    }
    return null;
}

/**
 * Declare a company bankrupt and update net worth.
 */
function declareCompanyBankrupt(
    company: Company,
    game: GameRecord,
    cause: Company['bankruptcyCause']
): void {
    company.status = 'bankrupt';
    company.valuation = 0;
    company.sharePrice = 0;
    company.bankruptcyCause = cause;

    if (game.gameState?.timeControl?.removePlayerVote) {
        game.gameState.timeControl.removePlayerVote(company.founderId);
    } else {
        game.gameState = deserializeGameState(game.gameState!);
        game.gameState.timeControl.removePlayerVote(company.founderId);
    }
    company.timeVote = 0;

    const portfolioValue = calculatePortfolioValue(
        company.portfolio,
        game.gameState!.macro,
        game.gameState!.companies
    );
    company.netWorth = company.cash + portfolioValue - company.totalDebt;

    const state = game.gameState!;
    if (!state.eventLog) state.eventLog = [];
    appendEvent(state, {
        id: uuidv4(),
        type: 'company_bankrupt',
        timestamp: new Date(state.currentDate),
        title: 'Company Bankrupt',
        description: `${company.name} has gone bankrupt.`,
        companyId: company.id,
        companyName: company.name
    });
}

/**
 * Execute action and mutate game. Returns error message or null on success.
 */
export function executeAction(ctx: ActionContext): string | null {
    const { game, playerId, action, data } = ctx;
    if (!game.gameState) return 'Game not found';

    ensureDeserialized(game);

    const company = findCompanyByPlayerId(game, playerId);
    if (!company) return 'Company not found';

    // Clear away state if this player was marked away
    const macro = game.gameState.macro;
    if (macro?.awayPlayerId === playerId) {
        macro.awayPlayerId = null;
        macro.awayPlayerName = null;
        macro.awaySince = undefined;
        macro.bootVotes = new Set<string>();
    }

    switch (action) {
        case 'budget_update': {
            if (company.status !== 'active') return 'Company is not active';
            company.weeklyBudget = data as WeeklyBudget;
            const wb = company.weeklyBudget;
            wb.reservePercent = Math.max(
                0,
                100 -
                    (wb.rdPercent +
                        wb.marketingPercent +
                        wb.lobbyingPercent +
                        wb.engineeringPercent +
                        wb.manufacturingPercent)
            );
            break;
        }

        case 'rd_focus': {
            if (company.status !== 'active') return 'Company is not active';
            const milestoneId = (data as { milestoneId?: string | null })?.milestoneId ?? null;
            company.techState.rdFocus =
                milestoneId && typeof milestoneId === 'string' ? milestoneId : null;
            break;
        }

        case 'time_vote': {
            if (company.status !== 'active') return 'Company is not active';
            const rate = (data as { rate: number }).rate;
            if (rate < 0 || rate > 10) return 'Time vote must be between 0 and 10';
            if (!(game.gameState.timeControl?.setPlayerVote)) {
                game.gameState = deserializeGameState(game.gameState);
            }
            game.gameState.timeControl.setPlayerVote(playerId, rate);
            company.timeVote = rate;
            break;
        }

        case 'investment_order':
            if (company.status !== 'active') return 'Company is not active';
            company.weeklyBudget.investmentOrders.push(data as InvestmentOrder);
            break;

        case 'asset_trade': {
            if (company.status !== 'active') return 'Company is not active';
            const payload = data as { side?: string; asset?: string; amount?: number };
            const { side, asset, amount } = payload ?? {};
            if (side !== 'buy' && side !== 'sell') return 'Invalid trade side';
            const validAssets = ['stock_index', 'bond_index', 'gold', 'bitcoin', 'real_estate'];
            if (typeof asset !== 'string' || !validAssets.includes(asset)) return 'Invalid asset';
            if (typeof amount !== 'number' || amount <= 0) return 'Invalid amount';
            const result = executeImmediateAssetTrade(
                company,
                side,
                asset,
                amount,
                game.gameState!.macro,
                game.gameState!.companies
            );
            if (!result.success) return result.error ?? 'Trade failed';
            const portfolioValue = calculatePortfolioValue(
                company.portfolio,
                game.gameState!.macro,
                game.gameState!.companies
            );
            company.netWorth = company.cash + company.valuation + portfolioValue - company.totalDebt;
            break;
        }

        case 'policy_vote': {
            const playerRecord = game.players.find((p) => p.playerId === playerId);
            if (playerRecord?.isAI) return 'Only human players may vote on policy decisions';
            if (company.status !== 'active') return 'Company is not active';
            const { questionId, vote, lobbyDollars } = data as {
                questionId: string;
                vote: 'yes' | 'no';
                lobbyDollars: number;
            };
            if (!questionId || !vote || typeof lobbyDollars !== 'number')
                return 'Invalid policy vote data';
            if (vote !== 'yes' && vote !== 'no') return 'Vote must be yes or no';
            const maxLobby = Math.min(Math.floor(company.cash * 0.5), 10_000_000);
            if (lobbyDollars > maxLobby)
                return 'Lobby amount cannot exceed 50% of available funds';

            if (!(game.gameState.macro.policyDecisions instanceof Map)) {
                game.gameState = deserializeGameState(game.gameState);
            }
            if (!game.gameState.macro.pendingPolicyQuestions) {
                game.gameState.macro.pendingPolicyQuestions = [];
            }
            const policyError = recordPolicyVote(
                game.gameState.macro,
                questionId,
                playerId,
                vote,
                lobbyDollars
            );
            if (policyError) return policyError;
            company.cash -= lobbyDollars;
            break;
        }

        case 'declare_bankruptcy':
            if (company.status === 'bankrupt') return null;
            declareCompanyBankrupt(company, game, {
                type: 'player_action',
                description:
                    'You declared bankruptcy and quit playing. You may continue watching the game as a spectator.',
                details: { actionType: 'declare_bankruptcy' }
            });
            break;

        case 'stock_buyback': {
            if (company.status !== 'active') return 'Company is not active';
            const amount = (data as { amount?: number })?.amount;
            if (typeof amount !== 'number' || amount <= 0) return 'Invalid buyback amount';
            if (company.cash < amount) return 'Insufficient cash for buyback';
            if (company.sharePrice <= 0) return 'Share price must be positive to execute buyback';
            const sharesToRetire = Math.floor(amount / company.sharePrice);
            if (sharesToRetire <= 0) return 'Amount too small to retire any shares';
            const newSharesOutstanding = company.sharesOutstanding - sharesToRetire;
            if (newSharesOutstanding < MIN_SHARES_OUTSTANDING) {
                return `Buyback would reduce shares below minimum (${MIN_SHARES_OUTSTANDING.toLocaleString()})`;
            }
            company.cash -= amount;
            company.sharesOutstanding = newSharesOutstanding;
            company.sharePrice = company.valuation / company.sharesOutstanding;
            const portfolioValue = calculatePortfolioValue(
                company.portfolio,
                game.gameState!.macro,
                game.gameState!.companies
            );
            company.netWorth = company.cash + company.valuation + portfolioValue - company.totalDebt;
            break;
        }

        case 'boot_vote': {
            if (company.status !== 'active') return 'Only active players can vote to boot';
            const awayPlayerId = macro?.awayPlayerId;
            if (!awayPlayerId) return 'No player is currently away to boot';
            if (awayPlayerId === playerId) return 'You cannot vote to boot yourself';
            if (!macro.bootVotes) macro.bootVotes = new Set<string>();
            macro.bootVotes.add(playerId);

            const humanPlayers = game.players.filter((p) => !p.isAI);
            const votersCount = humanPlayers.length - 1;
            const majority = Math.ceil(votersCount / 2);

            if (macro.bootVotes.size >= majority) {
                const awayCompany = Array.from(game.gameState!.companies!.values()).find(
                    (c) => c.founderId === awayPlayerId
                );
                if (awayCompany && awayCompany.status === 'active') {
                    declareCompanyBankrupt(awayCompany, game, {
                        type: 'player_action',
                        description: 'You were voted out by other players after leaving the game.',
                        details: {
                            actionType: 'boot_vote',
                            playerName: macro.awayPlayerName ?? 'Unknown'
                        }
                    });
                }
                macro.awayPlayerId = null;
                macro.awayPlayerName = null;
                macro.awaySince = undefined;
                macro.bootVotes = new Set<string>();
            }
            break;
        }

        default:
            return 'Invalid action';
    }

    applyGameEndChecks(game, game.gameState!);
    return null;
}
