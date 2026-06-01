import type { DailyGameStats } from './types';
import type { GameRecord } from '@dnd/game-core/types';

export function createEmptyStats(date: string): DailyGameStats {
    return {
        date,
        completedGames: 0,
        incompleteGames: 0,
        gamesStarted: 0,
        gamesWithMultipleHumans: 0,
        totalHumanPlayers: 0,
        totalAiPlayers: 0,
        startedPlayerNames: [],
        uniquePlayerNames: [],
        errors: []
    };
}

export function normalizeDailyGameStats(stats: DailyGameStats): void {
    if (stats.startedPlayerNames === undefined) {
        stats.startedPlayerNames = [];
    }
    if (stats.uniquePlayerNames === undefined) {
        stats.uniquePlayerNames = [];
    }
}

export function getTodayDateKey(): string {
    return new Date().toISOString().split('T')[0];
}

export function getDateKeyNDaysAgo(daysAgo: number): string {
    const date = new Date();
    date.setDate(date.getDate() - daysAgo);
    return date.toISOString().split('T')[0];
}

export function humanDisplayName(player: GameRecord['players'][0]): string {
    return (player.name || '').trim();
}

export function seatedHumans(game: GameRecord): GameRecord['players'] {
    return game.players.filter((p) => !p.isAI && humanDisplayName(p));
}

export function updatePlayerCounts(stats: DailyGameStats, game: GameRecord): void {
    const humanPlayers = seatedHumans(game);
    const aiPlayers = game.players.filter((p) => p.isAI);

    stats.totalHumanPlayers += humanPlayers.length;
    stats.totalAiPlayers += aiPlayers.length;

    if (humanPlayers.length >= 2) {
        stats.gamesWithMultipleHumans++;
    }

    const namesSet = new Set(stats.uniquePlayerNames);
    for (const player of humanPlayers) {
        const name = humanDisplayName(player);
        if (name) namesSet.add(name);
    }
    stats.uniquePlayerNames = Array.from(namesSet);
}

export function mergeStartedPlayerNames(stats: DailyGameStats, game: GameRecord): void {
    const namesSet = new Set(stats.startedPlayerNames ?? []);
    for (const player of seatedHumans(game)) {
        const name = humanDisplayName(player);
        if (name) namesSet.add(name);
    }
    stats.startedPlayerNames = Array.from(namesSet);
}
