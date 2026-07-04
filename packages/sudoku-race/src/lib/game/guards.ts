import type { GameRecord } from './types';

export function isSudokuGameRecord(game: unknown): game is GameRecord {
    if (!game || typeof game !== 'object') return false;
    const g = game as GameRecord;
    return typeof g.gameId === 'string' && g.sudoku != null && g.sudoku.settings != null;
}
