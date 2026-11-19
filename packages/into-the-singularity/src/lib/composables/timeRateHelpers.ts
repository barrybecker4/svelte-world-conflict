import { get } from 'svelte/store';
import { gameState } from '#lib/stores/gameState.js';
import { updateGameState } from '#lib/stores/gameState.js';
import type { GameState, PlayerRecord } from '#lib/game/types.js';
import { DEFAULT_MAX_TIME_RATE, MAX_MAX_TIME_RATE } from '#lib/game/constants/index.js';
import { logger } from 'multiplayer-framework/shared';

export const MIN_TIME_RATE = 0;

export function clampTimeRate(rate: number, maxRate: number = DEFAULT_MAX_TIME_RATE): number {
    if (!Number.isFinite(rate)) return MIN_TIME_RATE;
    const cap = Number.isFinite(maxRate) && maxRate > 0 ? Math.min(maxRate, MAX_MAX_TIME_RATE) : DEFAULT_MAX_TIME_RATE;
    return Math.max(MIN_TIME_RATE, Math.min(cap, rate));
}

function getAiPlayerIds(players: PlayerRecord[]): Set<string> {
    return new Set(players.filter(player => player.isAI).map(player => player.playerId));
}

export function getHumanPlayerIds(gameStateData: GameState, players: PlayerRecord[]): Set<string> {
    const humanPlayerIds = new Set<string>();
    const voteEntries = gameStateData.timeControl.playerVotes.entries();
    for (const [voterId] of voteEntries) {
        humanPlayerIds.add(voterId);
    }
    if (players.length === 0) return humanPlayerIds;

    const aiSet = getAiPlayerIds(players);
    for (const aiId of aiSet) {
        humanPlayerIds.delete(aiId);
    }
    return humanPlayerIds;
}

const NO_OTHER_HUMANS_MESSAGE = 'No other human players in this game.';

function formatVoteRateLabel(rate: number | undefined): string {
    if (rate !== undefined && Number.isFinite(rate)) {
        return `${rate.toFixed(1)} days/sec`;
    }
    return '—';
}

function shortPlayerIdForTooltip(playerId: string): string {
    return playerId.length > 12 ? `${playerId.slice(0, 8)}…` : playerId;
}

/**
 * Newline-separated lines for a tooltip listing other humans' time rate requests.
 */
export function formatOtherPlayersTimeRateTooltip(
    gameState: GameState | null,
    players: PlayerRecord[],
    localPlayerId: string | null
): string {
    if (!gameState) {
        return NO_OTHER_HUMANS_MESSAGE;
    }

    const votes = gameState.timeControl.playerVotes;
    const others = players
        .filter(p => !p.isAI && p.playerId !== localPlayerId)
        .sort((a, b) => a.name.localeCompare(b.name));

    const humanVoteIds = getHumanPlayerIds(gameState, players);
    const orphanIds = [...humanVoteIds].filter(id => id !== localPlayerId && !others.some(p => p.playerId === id));

    const rows: { sortKey: string; line: string }[] = [];

    for (const p of others) {
        rows.push({
            sortKey: p.name,
            line: `${p.name}: ${formatVoteRateLabel(votes.get(p.playerId))}`
        });
    }
    for (const id of orphanIds) {
        const label = shortPlayerIdForTooltip(id);
        rows.push({
            sortKey: label,
            line: `${label}: ${formatVoteRateLabel(votes.get(id))}`
        });
    }

    rows.sort((a, b) => a.sortKey.localeCompare(b.sortKey));

    if (rows.length === 0) {
        return NO_OTHER_HUMANS_MESSAGE;
    }

    return rows.map(r => r.line).join('\n');
}

export interface TimeRateContextForRetry {
    getPlayerId: () => string | null;
    incrementVoteUpdateCounter: () => void;
}

export async function syncLocalVoteBeforeRetry(
    gameId: string,
    context: TimeRateContextForRetry,
    rate: number
): Promise<void> {
    try {
        const gameResponse = await fetch(`/api/game/${gameId}`);
        if (!gameResponse.ok) {
            logger.error('syncLocalVoteBeforeRetry: game fetch not ok', gameResponse.status);
            return;
        }
        const gameData = (await gameResponse.json()) as { gameState?: unknown };
        if (!gameData.gameState) return;
        const playerId = context.getPlayerId();
        updateGameState(gameData.gameState as Parameters<typeof updateGameState>[0], playerId);
        const state = get(gameState);
        if (!state || !playerId) return;
        const maxRate = state.config?.maxTimeRate ?? DEFAULT_MAX_TIME_RATE;
        const clampedRate = clampTimeRate(rate, maxRate);
        state.timeControl.playerVotes.set(playerId, clampedRate);
        delete state.serverActualTimeRate;
        context.incrementVoteUpdateCounter();
    } catch (error) {
        logger.warn('Failed to sync local vote before retry:', error);
    }
}
