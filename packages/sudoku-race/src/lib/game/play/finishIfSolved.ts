import type { GameRecord } from '../types';
import { finishGame } from '../lifecycle/playingPhase';
import { isCompleteAndCorrect } from '../completion';
import type { SetCellResult } from './setCellResult';

export function finishIfSolved(
    game: GameRecord,
    board: number[][],
    onFinish?: () => void
): SetCellResult {
    const s = game.sudoku;
    if (!s.solution || !isCompleteAndCorrect(board, s.givens, s.solution)) {
        return { ok: true };
    }
    onFinish?.();
    finishGame(game);
    return { ok: true, gameEnded: true };
}
