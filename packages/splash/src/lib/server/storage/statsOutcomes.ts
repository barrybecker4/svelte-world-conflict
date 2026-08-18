import { mergeHumanPlayerNames } from 'multiplayer-framework/shared';
import type { GameRecord } from './types';

export type WinnerOutcomeStats = {
    humanWins: number;
    aiWins: number;
    draws: number;
    uniquePlayerNames?: string[];
};

export function recordWinnerOutcome(stats: WinnerOutcomeStats, game: GameRecord): void {
    const winnerIds = game.gameState?.winnerSlotIndices ?? [];
    if (winnerIds.length === 0) {
        stats.draws++;
        return;
    }

    const winners = winnerIds
        .map(id => game.players.find(p => p.slotIndex === id))
        .filter((p): p is NonNullable<typeof p> => !!p);

    if (winners.length === 0) {
        stats.draws++;
        return;
    }

    if (winners.length !== 1) {
        stats.draws++;
        return;
    }

    if (winners.some(p => !p.isAI)) {
        stats.humanWins++;
    } else {
        stats.aiWins++;
    }
}

export function recordCompletedGameStats(
    stats: WinnerOutcomeStats & { completedGames: number },
    game: GameRecord
): void {
    stats.completedGames++;
    recordWinnerOutcome(stats, game);
    mergeHumanPlayerNames(stats, game, 'uniquePlayerNames');
}
