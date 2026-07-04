import type { GameRecord, RedactedGameRecord } from '$lib/game/types';
import type { CellValidationState } from '$lib/game/validation';

export function getBoardForClient(
    game: GameRecord | RedactedGameRecord,
    slot: number | null
): number[][] | null {
    const s = game.sudoku;
    if ('myBoard' in s && s.myBoard) return s.myBoard;
    if (s.sharedBoard) return s.sharedBoard;
    if (slot !== null) return s.boardsBySlot?.[String(slot)] ?? null;
    return null;
}

export function getValidationForClient(
    game: GameRecord | RedactedGameRecord,
    slot: number | null
): CellValidationState[][] | null {
    const s = game.sudoku;
    if ('myValidation' in s && s.myValidation) return s.myValidation;
    if (s.sharedValidation) return s.sharedValidation;
    if (slot !== null) return s.validationBySlot?.[String(slot)] ?? null;
    return null;
}
