import { deserializeGameState } from '#lib/game/state/gameStateDeserializer.js';
import { createSimulationRngFromPersisted, persistSimulationRngState } from '#lib/game/simulation/simulationRng.js';
import {
    recordPolicyVote,
    getActiveHumanPlayerIds,
    resolvePendingPolicyQuestionsByRealtimeDeadline
} from '#lib/game/policy/policyQueue.js';
import { getMaxLobbyDollars } from '#lib/game/policy/maxLobby.js';
import type { Company, GameRecord } from '#lib/game/types.js';

export type PolicyVotePayload = { questionId: string; vote: 'yes' | 'no'; lobbyDollars: number };

export function validatePolicyVotePayload(data: unknown): PolicyVotePayload | string {
    const payload = data as { questionId: string; vote: 'yes' | 'no'; lobbyDollars: number };
    if (!payload.questionId || !payload.vote || typeof payload.lobbyDollars !== 'number') {
        return 'Invalid policy vote data';
    }
    if (!Number.isFinite(payload.lobbyDollars)) {
        return 'Lobby dollars must be a finite number';
    }
    if (payload.vote !== 'yes' && payload.vote !== 'no') return 'Vote must be yes or no';
    return payload;
}

export function ensurePolicyVoteMacroStructures(game: GameRecord): void {
    let gameState = game.gameState!;
    if (!(gameState.macro.policyDecisions instanceof Map)) {
        gameState = deserializeGameState(gameState);
        game.gameState = gameState;
    }
    if (!game.gameState!.macro.pendingPolicyQuestions) {
        game.gameState!.macro.pendingPolicyQuestions = [];
    }
}

export function applyPolicyVoteAndResolve(
    game: GameRecord,
    company: Company,
    playerId: string,
    payload: PolicyVotePayload
): string | null {
    const policyError = recordPolicyVote(
        game.gameState!.macro,
        payload.questionId,
        playerId,
        payload.vote,
        payload.lobbyDollars
    );
    if (policyError) return policyError;
    company.cash -= payload.lobbyDollars;
    const gs = game.gameState!;
    const rng = createSimulationRngFromPersisted(gs);
    try {
        const humanPlayerIds = new Set(game.players.filter(p => !p.isAI).map(p => p.playerId));
        const activeHumanIds = getActiveHumanPlayerIds(gs, humanPlayerIds);
        resolvePendingPolicyQuestionsByRealtimeDeadline(gs, activeHumanIds, Date.now(), rng);
    } finally {
        persistSimulationRngState(gs, rng);
    }
    return null;
}
