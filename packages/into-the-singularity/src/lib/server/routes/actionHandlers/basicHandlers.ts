import { deserializeGameState } from '$lib/game/state/gameStateDeserializer';
import {
    recordPolicyVote,
    getActiveHumanPlayerIds,
    resolvePendingPolicyQuestionsByRealtimeDeadline
} from '$lib/game/policy/policyQueue';
import { getMaxLobbyDollars } from '$lib/game/policy/maxLobby';
import type { Company, GameRecord, InvestmentOrder, WeeklyBudget } from '$lib/game/types';
import { validateAndMergeWeeklyBudget } from './weeklyBudgetPayload';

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
    company.weeklyBudget.investmentOrders.push(data as InvestmentOrder);
    return null;
}

export function handlePolicyVote(game: GameRecord, company: Company, playerId: string, data: unknown): string | null {
    const playerRecord = game.players.find(p => p.playerId === playerId);
    if (playerRecord?.isAI) return 'Only human players may vote on policy decisions';
    if (company.status !== 'active') return 'Company is not active';
    const payload = data as { questionId: string; vote: 'yes' | 'no'; lobbyDollars: number };
    if (!payload.questionId || !payload.vote || typeof payload.lobbyDollars !== 'number') {
        return 'Invalid policy vote data';
    }
    if (!Number.isFinite(payload.lobbyDollars)) {
        return 'Lobby dollars must be a finite number';
    }
    if (payload.vote !== 'yes' && payload.vote !== 'no') return 'Vote must be yes or no';
    const maxLobby = getMaxLobbyDollars(company.cash);
    if (payload.lobbyDollars > maxLobby) {
        return 'Lobby amount cannot exceed 10% of available funds (rounded to 1 significant digit)';
    }
    let gameState = game.gameState!;
    if (!(gameState.macro.policyDecisions instanceof Map)) {
        gameState = deserializeGameState(gameState);
        game.gameState = gameState;
    }
    if (!game.gameState!.macro.pendingPolicyQuestions) {
        game.gameState!.macro.pendingPolicyQuestions = [];
    }
    const policyError = recordPolicyVote(
        game.gameState!.macro,
        payload.questionId,
        playerId,
        payload.vote,
        payload.lobbyDollars
    );
    if (policyError) return policyError;
    company.cash -= payload.lobbyDollars;
    // Resolve immediately when all active humans have voted (e.g. single-human games),
    // so the same question does not linger in read-only UI until the next tick cycle.
    const humanPlayerIds = new Set(game.players.filter(p => !p.isAI).map(p => p.playerId));
    const activeHumanIds = getActiveHumanPlayerIds(game.gameState!, humanPlayerIds);
    resolvePendingPolicyQuestionsByRealtimeDeadline(game.gameState!, activeHumanIds, Date.now());
    return null;
}
