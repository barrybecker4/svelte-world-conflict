import { deserializeGameState } from '$lib/game/state/gameStateDeserializer';
import { getMaxLobbyDollars } from '$lib/game/policy/maxLobby';
import type { Company, GameRecord, WeeklyBudget } from '$lib/game/types';
import { validateAndMergeWeeklyBudget } from './weeklyBudgetPayload';
import { parseInvestmentOrderItem } from './investmentOrderPayload';
import {
    validatePolicyVotePayload,
    ensurePolicyVoteMacroStructures,
    applyPolicyVoteAndResolve
} from './policyVoteHandlers';

export function handleBudgetUpdate(company: Company, data: unknown): string | null {
    if (company.status !== 'active') return 'Company is not active';
    const merged = validateAndMergeWeeklyBudget(data, company.weeklyBudget);
    if (typeof merged === 'string') return merged;
    company.weeklyBudget = merged;
    return null;
}

export function handleRdFocus(company: Company, data: unknown): string | null {
    if (company.status !== 'active') return 'Company is not active';
    const milestoneId = (data as { milestoneId?: string | null })?.milestoneId ?? null;
    company.techState.rdFocus = milestoneId && typeof milestoneId === 'string' ? milestoneId : null;
    return null;
}

export function handleTimeVote(game: GameRecord, company: Company, playerId: string, data: unknown): string | null {
    if (company.status !== 'active') return 'Company is not active';
    const rate = (data as { rate: number }).rate;
    if (rate < 0 || rate > 10) return 'Time vote must be between 0 and 10';
    let gameState = game.gameState!;
    if (!gameState.timeControl?.setPlayerVote) {
        gameState = deserializeGameState(gameState);
        game.gameState = gameState;
    }
    game.gameState!.timeControl.setPlayerVote(playerId, rate);
    company.timeVote = rate;
    return null;
}

export function handleInvestmentOrder(company: Company, data: unknown): string | null {
    if (company.status !== 'active') return 'Company is not active';
    const order = parseInvestmentOrderItem(data, { kind: 'action' });
    if (typeof order === 'string') return order;
    company.weeklyBudget.investmentOrders.push(order);
    return null;
}

export function handlePolicyVote(game: GameRecord, company: Company, playerId: string, data: unknown): string | null {
    const playerRecord = game.players.find(p => p.playerId === playerId);
    if (playerRecord?.isAI) return 'Only human players may vote on policy decisions';
    if (company.status !== 'active') return 'Company is not active';
    const payload = validatePolicyVotePayload(data);
    if (typeof payload === 'string') return payload;
    const maxLobby = getMaxLobbyDollars(company.cash);
    if (payload.lobbyDollars > maxLobby) {
        return 'Lobby amount cannot exceed 10% of available funds (rounded to 1 significant digit)';
    }
    ensurePolicyVoteMacroStructures(game);
    return applyPolicyVoteAndResolve(game, company, playerId, payload);
}
