import type { GameRecord } from '../types';
import { occupiedSlots, finishGame } from '../lifecycle/playingPhase';
import { slotKey } from '../grid/keys';

export function isSeatFailed(game: GameRecord, slot: number): boolean {
    return game.sudoku.failedAtBySlot?.[slotKey(slot)] != null;
}

export function allOccupiedSeatsFailed(game: GameRecord): boolean {
    const slots = occupiedSlots(game);
    if (slots.length === 0) return false;
    return slots.every(slot => isSeatFailed(game, slot));
}

export function remainingMistakes(game: GameRecord, slot: number): number | null {
    const limit = game.sudoku.settings.mistakeLimit;
    if (limit <= 0) return null;
    const used = game.sudoku.mistakesBySlot?.[slotKey(slot)] ?? 0;
    return Math.max(0, limit - used);
}

/** True when placing `value` on the cell is a countable incorrect guess. */
export function isIncorrectGuess(
    currentValue: number,
    value: number,
    solutionValue: number | undefined
): boolean {
    if (value === 0) return false;
    if (value === currentValue) return false;
    if (solutionValue === undefined) return false;
    return value !== solutionValue;
}

/**
 * Record a mistake for placing an incorrect digit. Returns flags for the set-cell response.
 * Caller should only invoke when `isIncorrectGuess` is true.
 */
export function recordIncorrectGuess(
    game: GameRecord,
    slot: number,
    now: number
): { mistake: true; eliminated?: boolean; gameEnded?: boolean } {
    const s = game.sudoku;
    const key = slotKey(slot);
    s.mistakesBySlot ??= {};
    s.mistakesBySlot[key] = (s.mistakesBySlot[key] ?? 0) + 1;

    const limit = s.settings.mistakeLimit;
    const result: { mistake: true; eliminated?: boolean; gameEnded?: boolean } = { mistake: true };

    if (limit > 0 && (s.mistakesBySlot[key] ?? 0) >= limit) {
        s.failedAtBySlot ??= {};
        s.failedAtBySlot[key] = now;
        result.eliminated = true;
        if (allOccupiedSeatsFailed(game)) {
            finishGame(game);
            result.gameEnded = true;
        }
    }

    return result;
}
