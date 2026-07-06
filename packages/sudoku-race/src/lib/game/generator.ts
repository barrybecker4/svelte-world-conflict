import type { Difficulty, GridSize } from './constants';
import { CLUE_COUNT_RANGES } from './constants';
import { cloneGrid, countNonZeroCells } from './units';
import { countSolutions, generateFullSolution } from './solver';
import { shufflePositions } from './puzzle/rng';

export interface GeneratedPuzzle {
    givens: number[][];
    solution: number[][];
    clueCount: number;
}

export function generatePuzzle(gridSize: GridSize, difficulty: Difficulty, seed: number): GeneratedPuzzle {
    const solution = generateFullSolution(gridSize, seed);
    const range = CLUE_COUNT_RANGES[gridSize][difficulty];
    const targetClues = range.min + (seed % (range.max - range.min + 1));
    const givens = carvePuzzleFromSolution(solution, targetClues, seed + 1000);
    return { givens, solution, clueCount: countNonZeroCells(givens) };
}

function carvePuzzleFromSolution(solution: number[][], targetClues: number, seed: number): number[][] {
    const len = solution.length;
    const puzzle = cloneGrid(solution);

    for (const [r, c] of shufflePositions(len, seed)) {
        if (countNonZeroCells(puzzle) <= targetClues) break;

        const saved = puzzle[r]![c]!;
        puzzle[r]![c] = 0;

        if (countSolutions(puzzle, 2) !== 1) {
            puzzle[r]![c] = saved;
        }
    }

    return puzzle;
}

export function createPlayerBoardFromGivens(givens: number[][]): number[][] {
    return givens.map(row => [...row]);
}
