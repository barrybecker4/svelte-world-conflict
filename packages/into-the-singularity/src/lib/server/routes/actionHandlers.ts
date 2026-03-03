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
    const gameState = game.gameState;
    if (!gameState) return;
    const timeControl = gameState.timeControl;
    if (!(timeControl?.playerVotes instanceof Map)) {
        game.gameState = deserializeGameState(gameState);
    }
    const state = game.gameState!;
    const companies = state.companies;
    if (!(companies instanceof Map)) {
        state.companies = new Map(Object.entries(companies || {}));
    }
}

/**
 * Find player's company by founderId
 */
function findCompanyByPlayerId(game: GameRecord, playerId: string): Company | null {
    const gameState = game.gameState!;
    const companies = gameState.companies!;
    const companyValues = companies.values();
    for (const company of companyValues) {
        if (company.founderId === playerId) return company;
    }
    return null;
}

function removeTimeVoteAndAppendBankruptEvent(
    company: Company,
    game: GameRecord
): void {
    const gameState = game.gameState!;
    const timeControl = gameState.timeControl;
    if (timeControl?.removePlayerVote) {
        timeControl.removePlayerVote(company.founderId);
    } else {
        const deserialized = deserializeGameState(gameState);
        game.gameState = deserialized;
        deserialized.timeControl.removePlayerVote(company.founderId);
    }
    company.timeVote = 0;

    const state = game.gameState!;
    const macro = state.macro;
    const companies = state.companies;
    const portfolioValue = calculatePortfolioValue(company.portfolio, macro, companies);
    if (macro.monetaryStandard === 'bitcoin') {
        const btcPrice = macro.assetPrices?.bitcoin ?? 1;
        company.netWorth =
            btcPrice > 0 ? company.cash + portfolioValue / btcPrice - company.totalDebt : company.cash - company.totalDebt;
    } else {
        company.netWorth = company.cash + portfolioValue - company.totalDebt;
    }

    const eventLog = state.eventLog;
    if (!eventLog) state.eventLog = [];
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
 * Declare a company bankrupt and update net worth.
 */
function declareCompanyBankrupt(company: Company, game: GameRecord, cause: Company['bankruptcyCause']): void {
    company.status = 'bankrupt';
    company.valuation = 0;
    company.sharePrice = 0;
    company.bankruptcyCause = cause;
    removeTimeVoteAndAppendBankruptEvent(company, game);
}

function handleBudgetUpdate(company: Company, data: unknown): string | null {
    if (company.status !== 'active') return 'Company is not active';
    company.weeklyBudget = data as WeeklyBudget;
    return null;
}

function handleRdFocus(company: Company, data: unknown): string | null {
    if (company.status !== 'active') return 'Company is not active';
    const payload = data as { milestoneId?: string | null };
    const milestoneId = payload?.milestoneId ?? null;
    company.techState.rdFocus = milestoneId && typeof milestoneId === 'string' ? milestoneId : null;
    return null;
}

function handleTimeVote(game: GameRecord, company: Company, playerId: string, data: unknown): string | null {
    if (company.status !== 'active') return 'Company is not active';
    const rate = (data as { rate: number }).rate;
    if (rate < 0 || rate > 10) return 'Time vote must be between 0 and 10';
    let gameState = game.gameState!;
    const timeControl = gameState.timeControl;
    if (!timeControl?.setPlayerVote) {
        gameState = deserializeGameState(gameState);
        game.gameState = gameState;
    }
    game.gameState!.timeControl.setPlayerVote(playerId, rate);
    company.timeVote = rate;
    return null;
}

function handleInvestmentOrder(company: Company, data: unknown): string | null {
    if (company.status !== 'active') return 'Company is not active';
    const orders = company.weeklyBudget.investmentOrders;
    orders.push(data as InvestmentOrder);
    return null;
}

function handleAssetTrade(game: GameRecord, company: Company, data: unknown): string | null {
    if (company.status !== 'active') return 'Company is not active';
    const payload = data as { side?: string; asset?: string; amount?: number };
    const side = payload?.side;
    const asset = payload?.asset;
    const amount = payload?.amount;
    if (side !== 'buy' && side !== 'sell') return 'Invalid trade side';
    const validAssets = ['stock_index', 'bond_index', 'gold', 'bitcoin', 'real_estate'];
    if (typeof asset !== 'string' || !validAssets.includes(asset)) return 'Invalid asset';
    const gameState = game.gameState!;
    const monetaryStandard = gameState.macro.monetaryStandard;
    if (side === 'buy' && asset === 'bitcoin' && monetaryStandard === 'bitcoin') {
        return 'Cannot buy bitcoin under bitcoin standard';
    }
    if (side === 'sell' && asset === 'bitcoin' && monetaryStandard === 'bitcoin') {
        return 'Cannot sell bitcoin under bitcoin standard';
    }
    if (asset === 'bond_index' && monetaryStandard === 'bitcoin') {
        return 'Bonds are not tradable under Bitcoin standard';
    }
    if (typeof amount !== 'number' || amount <= 0) return 'Invalid amount';

    const stateMacro = gameState.macro;
    const stateCompanies = gameState.companies;
    const result = executeImmediateAssetTrade(company, side, asset, amount, stateMacro, stateCompanies);
    if (!result.success) return result.error ?? 'Trade failed';

    const portfolioValue = calculatePortfolioValue(company.portfolio, stateMacro, stateCompanies);
    if (stateMacro.monetaryStandard === 'bitcoin') {
        const btcPrice = stateMacro.assetPrices?.bitcoin ?? 1;
        company.netWorth =
            btcPrice > 0
                ? company.cash + company.valuation + portfolioValue / btcPrice - (company.totalDebt ?? 0)
                : company.cash - (company.totalDebt ?? 0);
    } else {
        company.netWorth = company.cash + company.valuation + portfolioValue - company.totalDebt;
    }
    return null;
}

function handlePolicyVote(game: GameRecord, company: Company, playerId: string, data: unknown): string | null {
    const players = game.players;
    const playerRecord = players.find(p => p.playerId === playerId);
    if (playerRecord?.isAI) return 'Only human players may vote on policy decisions';
    if (company.status !== 'active') return 'Company is not active';
    const payload = data as { questionId: string; vote: 'yes' | 'no'; lobbyDollars: number };
    const questionId = payload.questionId;
    const vote = payload.vote;
    const lobbyDollars = payload.lobbyDollars;
    if (!questionId || !vote || typeof lobbyDollars !== 'number') return 'Invalid policy vote data';
    if (vote !== 'yes' && vote !== 'no') return 'Vote must be yes or no';
    let gameState = game.gameState!;
    const maxLobby =
        gameState.macro.monetaryStandard === 'bitcoin'
            ? Math.min(company.cash * 0.5, 10_000_000)
            : Math.min(Math.floor(company.cash * 0.5), 10_000_000);
    if (lobbyDollars > maxLobby) return 'Lobby amount cannot exceed 50% of available funds';
    const macroState = gameState.macro;
    if (!(macroState.policyDecisions instanceof Map)) {
        gameState = deserializeGameState(gameState);
        game.gameState = gameState;
    }
    const pendingQuestions = game.gameState!.macro.pendingPolicyQuestions;
    if (!pendingQuestions) {
        game.gameState!.macro.pendingPolicyQuestions = [];
    }
    const policyError = recordPolicyVote(
        game.gameState!.macro,
        questionId,
        playerId,
        vote,
        lobbyDollars
    );
    if (policyError) return policyError;
    company.cash -= lobbyDollars;
    return null;
}

function handleDeclareBankruptcy(company: Company, game: GameRecord): string | null {
    if (company.status === 'bankrupt') return null;
    declareCompanyBankrupt(company, game, {
        type: 'player_action',
        description:
            'You declared bankruptcy and quit playing. You may continue watching the game as a spectator.',
        details: { actionType: 'declare_bankruptcy' }
    });
    return null;
}

function handleStockBuyback(game: GameRecord, company: Company, data: unknown): string | null {
    if (company.status !== 'active') return 'Company is not active';
    const payload = data as { amount?: number };
    const amount = payload?.amount;
    if (typeof amount !== 'number' || amount <= 0) return 'Invalid buyback amount';
    if (company.cash < amount) return 'Insufficient cash for buyback';
    if (company.sharePrice <= 0) return 'Share price must be positive to execute buyback';
    const gameState = game.gameState!;
    const macro = gameState.macro;
    const amountForShares =
        macro.monetaryStandard === 'bitcoin'
            ? amount * (macro.assetPrices?.bitcoin ?? 1)
            : amount;
    const sharesToRetire = Math.floor(amountForShares / company.sharePrice);
    if (sharesToRetire <= 0) return 'Amount too small to retire any shares';
    const newSharesOutstanding = company.sharesOutstanding - sharesToRetire;
    if (newSharesOutstanding < MIN_SHARES_OUTSTANDING) {
        return `Buyback would reduce shares below minimum (${MIN_SHARES_OUTSTANDING.toLocaleString()})`;
    }
    company.cash -= amount;
    company.sharesOutstanding = newSharesOutstanding;
    company.sharePrice = company.valuation / company.sharesOutstanding;

    const companies = gameState.companies;
    const portfolioValue = calculatePortfolioValue(company.portfolio, macro, companies);
    if (macro.monetaryStandard === 'bitcoin') {
        const btcPrice = macro.assetPrices?.bitcoin ?? 1;
        company.netWorth =
            btcPrice > 0
                ? company.cash + company.valuation + portfolioValue / btcPrice - (company.totalDebt ?? 0)
                : company.cash - (company.totalDebt ?? 0);
    } else {
        company.netWorth = company.cash + company.valuation + portfolioValue - company.totalDebt;
    }
    return null;
}

function handleBootVote(
    game: GameRecord,
    company: Company,
    playerId: string
): string | null {
    const gameState = game.gameState!;
    const macro = gameState.macro;
    if (company.status !== 'active') return 'Only active players can vote to boot';
    const awayPlayerId = macro?.awayPlayerId;
    if (!awayPlayerId) return 'No player is currently away to boot';
    if (awayPlayerId === playerId) return 'You cannot vote to boot yourself';
    if (!macro.bootVotes) macro.bootVotes = new Set<string>();
    const bootVotesSet = macro.bootVotes;
    bootVotesSet.add(playerId);

    const humanPlayers = game.players.filter(p => !p.isAI);
    const votersCount = humanPlayers.length - 1;
    const majority = Math.ceil(votersCount / 2);

    if (bootVotesSet.size < majority) return null;

    const companies = gameState.companies!;
    const companyValues = Array.from(companies.values());
    const awayCompany = companyValues.find(c => c.founderId === awayPlayerId);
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
    return null;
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

    const gameState = game.gameState!;
    const macro = gameState.macro;
    if (macro?.awayPlayerId === playerId) {
        macro.awayPlayerId = null;
        macro.awayPlayerName = null;
        macro.awaySince = undefined;
        macro.bootVotes = new Set<string>();
    }

    let error: string | null = null;
    switch (action) {
        case 'budget_update':
            error = handleBudgetUpdate(company, data);
            break;
        case 'rd_focus':
            error = handleRdFocus(company, data);
            break;
        case 'time_vote':
            error = handleTimeVote(game, company, playerId, data);
            break;
        case 'investment_order':
            error = handleInvestmentOrder(company, data);
            break;
        case 'asset_trade':
            error = handleAssetTrade(game, company, data);
            break;
        case 'policy_vote':
            error = handlePolicyVote(game, company, playerId, data);
            break;
        case 'declare_bankruptcy':
            error = handleDeclareBankruptcy(company, game);
            break;
        case 'stock_buyback':
            error = handleStockBuyback(game, company, data);
            break;
        case 'boot_vote':
            error = handleBootVote(game, company, playerId);
            break;
        default:
            return 'Invalid action';
    }
    if (error !== null) return error;

    applyGameEndChecks(game, game.gameState!);
    return null;
}
