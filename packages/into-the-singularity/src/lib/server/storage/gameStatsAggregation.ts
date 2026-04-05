import type { DailyGameStats } from './types';
import type { GameRecord } from '$lib/game/types';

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

export function getTodayDateKey(): string {
    return new Date().toISOString().split('T')[0];
}

export function getDateKeyNDaysAgo(daysAgo: number): string {
    const date = new Date();
    date.setDate(date.getDate() - daysAgo);
    return date.toISOString().split('T')[0];
}

export function displayNameForPlayer(game: GameRecord, player: GameRecord['players'][0]): string {
    const name = (player.name || '').trim();
    if (name) return name;
    const companies = game.gameState?.companies;
    if (!player.companyId || !companies) return '';
    const company =
        companies instanceof Map
            ? companies.get(player.companyId)
            : (companies as Record<string, { name?: string }>)[player.companyId];
    return company?.name?.trim() ?? '';
}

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
        const displayName = displayNameForPlayer(game, player);
        if (displayName) namesSet.add(displayName);
    }
    stats.uniquePlayerNames = Array.from(namesSet);
}

export function mergeStartedPlayerNames(stats: DailyGameStats, game: GameRecord): void {
    const namesSet = new Set(stats.startedPlayerNames ?? []);
    const humanPlayers = game.players.filter(p => !p.isAI);
    for (const player of humanPlayers) {
        const displayName = displayNameForPlayer(game, player);
        if (displayName) namesSet.add(displayName);
    }
    stats.startedPlayerNames = Array.from(namesSet);
}

export function ensureStartedPlayerNames(stats: DailyGameStats): void {
    if (stats.startedPlayerNames === undefined) {
        stats.startedPlayerNames = [];
    }
}
