/**
 * Pure stats aggregation helpers for game completion.
 * Extracted for unit testing; used by GameStatsService.
 */
import type { DailyGameStats, GameRecord } from './types';

export type EndReason = 'ELIMINATION' | 'TIME_LIMIT' | 'RESIGNATION';

/**
 * Determine end reason for Galactopoly game
 */
export function determineEndReason(game: GameRecord): EndReason | null {
    if (!game.gameState) {
        return null;
    }

    const gameState = game.gameState;

    if (gameState.endResult && gameState.endResult !== 'DRAWN_GAME') {
        const duration = (game.lastUpdateAt - game.createdAt) / (60 * 1000);
        if (duration < 5) {
            return 'RESIGNATION';
        }
        return 'ELIMINATION';
    }

    if (gameState.endResult === 'DRAWN_GAME') {
        return 'TIME_LIMIT';
    }

    return 'ELIMINATION';
}

/**
 * Update player counts in stats
 */
export function updatePlayerCounts(stats: DailyGameStats, game: GameRecord): void {
    const humanPlayers = game.players.filter(p => !p.isAI);
    const aiPlayers = game.players.filter(p => p.isAI);

    stats.totalHumanPlayers += humanPlayers.length;
    stats.totalAiPlayers += aiPlayers.length;

    if (humanPlayers.length >= 2) {
        stats.gamesWithMultipleHumans++;
    }

    const namesSet = new Set(stats.uniquePlayerNames);
    for (const player of humanPlayers) {
        namesSet.add(player.name);
    }
    stats.uniquePlayerNames = Array.from(namesSet);
}

/**
 * Update duration statistics in stats (in minutes)
 */
export function updateDurationStats(stats: DailyGameStats, durationMinutes: number): void {
    stats.totalDurationMinutes += durationMinutes;
    stats.minDurationMinutes = Math.min(
        stats.minDurationMinutes === Infinity ? durationMinutes : stats.minDurationMinutes,
        durationMinutes
    );
    stats.maxDurationMinutes = Math.max(stats.maxDurationMinutes, durationMinutes);
}

/**
 * Update end reason counts in stats
 */
export function updateEndReason(stats: DailyGameStats, reason: EndReason | null): void {
    if (!reason) return;

    switch (reason) {
        case 'ELIMINATION':
            stats.endReasons.elimination++;
            break;
        case 'TIME_LIMIT':
            stats.endReasons.timeLimit++;
            break;
        case 'RESIGNATION':
            stats.endReasons.resignation++;
            break;
    }
}

/**
 * Update winner counts in stats based on game end result
 */
export function updateWinnerStats(stats: DailyGameStats, endResult: unknown): void {
    if (endResult === 'DRAWN_GAME') {
        stats.winners.drawn++;
    } else if (endResult && typeof endResult === 'object' && 'isAI' in endResult) {
        if ((endResult as { isAI: boolean }).isAI) {
            stats.winners.ai++;
        } else {
            stats.winners.human++;
        }
    }
}
