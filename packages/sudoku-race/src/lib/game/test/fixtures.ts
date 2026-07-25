import { createNewGameRecord } from '../lifecycle/createGameRecord';
import { beginPlayingPhase } from '../lifecycle/playingPhase';
import { PLAYER_COLORS } from '../constants';
import type { SudokuSettings } from '../types';

export const defaultTestSettings: SudokuSettings = {
    playMode: 'competitive',
    difficulty: 'easy',
    gridSize: 9,
    allowValidation: true,
    showValidationReasons: false,
    allowPencilMarks: true,
    allowCellNotes: false,
    mistakeLimit: 0
};

export function firstEmptyCell(givens: number[][]): [number, number] {
    for (let r = 0; r < givens.length; r++) {
        for (let c = 0; c < givens[r]!.length; c++) {
            if (givens[r]![c]! === 0) return [r, c];
        }
    }
    throw new Error('no empty cell');
}

export function activeCompetitiveGame(
    overrides?: Partial<SudokuSettings>,
    seed = 1_000
) {
    const game = createNewGameRecord('g1', 'Alice', 2, PLAYER_COLORS, {
        ...defaultTestSettings,
        ...overrides
    });
    game.players[1]!.name = 'Bob';
    game.status = 'ACTIVE';
    beginPlayingPhase(game, seed);
    return game;
}

export function activeCollaborativeGame(
    overrides?: Partial<SudokuSettings>,
    seed = 100
) {
    const game = createNewGameRecord('g-collab', 'Alice', 2, PLAYER_COLORS, {
        ...defaultTestSettings,
        playMode: 'collaborative',
        ...overrides
    });
    game.players[1]!.name = 'Bob';
    game.status = 'ACTIVE';
    beginPlayingPhase(game, seed);
    return game;
}

/** Fill every empty cell with the solution digit for the given slot. */
export function fillBoardFromSolution(
    apply: (
        slot: number,
        row: number,
        col: number,
        value: number,
        now: number
    ) => void,
    givens: number[][],
    solution: number[][],
    slot: number,
    now = Date.now()
): void {
    for (let r = 0; r < givens.length; r++) {
        for (let c = 0; c < givens[r]!.length; c++) {
            if (givens[r]![c]! === 0) {
                apply(slot, r, c, solution[r]![c]!, now);
            }
        }
    }
}
