import type { DailyGameStats } from './types';
import type { GameRecord } from '$lib/game/types';
import { parseMacroTransitionDate } from '$lib/game/macro/bitcoinStandardTransitionDate';
import { getCurrentGameYear } from '$lib/server/game/lifecycle/gameEndWinners';

export function createEmptyStats(date: string): DailyGameStats {
    return {
        date,
        completedGames: 0,
        incompleteGames: 0,
        gamesStarted: 0,
        completedEndYearSum: 0,
        completedEndYearCount: 0,
        singularityYearSum: 0,
        singularityCompletedCount: 0,
        bitcoinStandardYearSum: 0,
        bitcoinStandardReachedCount: 0,
        endedSingularity: 0,
        endedTie: 0,
        endedHumanityWipeout: 0,
        endedLastStanding: 0,
        endedEndYear: 0,
        endedAllHumansOut: 0,
        gamesWithMultipleHumans: 0,
        totalHumanPlayers: 0,
        totalAiPlayers: 0,
        startedPlayerNames: [],
        uniquePlayerNames: [],
        errors: []
    };
}

/** Fill missing analytics fields on legacy KV blobs. */
export function normalizeDailyGameStats(stats: DailyGameStats): void {
    ensureStartedPlayerNames(stats);
    if (stats.completedEndYearSum === undefined) stats.completedEndYearSum = 0;
    if (stats.completedEndYearCount === undefined) stats.completedEndYearCount = 0;
    if (stats.singularityYearSum === undefined) stats.singularityYearSum = 0;
    if (stats.singularityCompletedCount === undefined) stats.singularityCompletedCount = 0;
    if (stats.bitcoinStandardYearSum === undefined) stats.bitcoinStandardYearSum = 0;
    if (stats.bitcoinStandardReachedCount === undefined) stats.bitcoinStandardReachedCount = 0;
    if (stats.endedSingularity === undefined) stats.endedSingularity = 0;
    if (stats.endedTie === undefined) stats.endedTie = 0;
    if (stats.endedHumanityWipeout === undefined) stats.endedHumanityWipeout = 0;
    if (stats.endedLastStanding === undefined) stats.endedLastStanding = 0;
    if (stats.endedEndYear === undefined) stats.endedEndYear = 0;
    if (stats.endedAllHumansOut === undefined) stats.endedAllHumansOut = 0;
}

export function recordCompletionAnalytics(stats: DailyGameStats, game: GameRecord): void {
    const state = game.gameState;
    if (!state) return;

    const endYear = getCurrentGameYear(state);
    stats.completedEndYearSum += endYear;
    stats.completedEndYearCount++;

    if (game.endReason === 'singularity') {
        stats.singularityYearSum += endYear;
        stats.singularityCompletedCount++;
    }

    const btcDate = parseMacroTransitionDate(state.macro);
    if (btcDate != null && !Number.isNaN(btcDate.getTime())) {
        stats.bitcoinStandardYearSum += btcDate.getFullYear();
        stats.bitcoinStandardReachedCount++;
    }

    switch (game.endReason) {
        case 'singularity':
            stats.endedSingularity++;
            break;
        case 'tie':
            stats.endedTie++;
            break;
        case 'humanity_wipeout':
            stats.endedHumanityWipeout++;
            break;
        case 'last_standing':
            stats.endedLastStanding++;
            break;
        case 'end_year':
            stats.endedEndYear++;
            break;
        case 'all_humans_out':
            stats.endedAllHumansOut++;
            break;
        default:
            break;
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
