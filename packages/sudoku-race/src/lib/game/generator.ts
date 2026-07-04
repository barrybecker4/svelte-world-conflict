import type { Difficulty, GridSize } from './constants';
import { CLUE_COUNT_RANGES } from './constants';
import { cloneGrid, createEmptyGrid } from './units';
import { countSolutions, generateFullSolution } from './solver';

export interface GeneratedPuzzle {
    givens: number[][];
    solution: number[][];
    clueCount: number;
}

export function generatePuzzle(
    gridSize: GridSize,
    difficulty: Difficulty,
    seed: number
): GeneratedPuzzle {
    const solution = generateFullSolution(gridSize, seed);
    const range = CLUE_COUNT_RANGES[gridSize][difficulty];
    const targetClues = range.min + (seed % (range.max - range.min + 1));
    const givens = createPuzzleFromSolution(solution, targetClues, seed + 1000);
    const clueCount = countGivens(givens);
    return { givens, solution, clueCount };
}

function createPuzzleFromSolution(
    solution: number[][],
    targetClues: number,
    seed: number
): number[][] {
    const len = solution.length;
    const puzzle = cloneGrid(solution);
    const positions = shufflePositions(len, seed);

    for (const [r, c] of positions) {
        const currentClues = countGivens(puzzle);
        if (currentClues <= targetClues) break;

        const saved = puzzle[r]![c]!;
        puzzle[r]![c] = 0;

        if (countSolutions(puzzle, 2) !== 1) {
            puzzle[r]![c] = saved;
        }
    }

    return puzzle;
}

function countGivens(grid: number[][]): number {
    let count = 0;
    for (const row of grid) {
        for (const v of row) {
            if (v !== 0) count++;
        }
    }
    return count;
}

function shufflePositions(len: number, seed: number): [number, number][] {
    const positions: [number, number][] = [];
    for (let r = 0; r < len; r++) {
        for (let c = 0; c < len; c++) {
            positions.push([r, c]);
        }
    }
    const rng = mulberry32(seed);
    for (let i = positions.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [positions[i], positions[j]] = [positions[j]!, positions[i]!];
    }
    return positions;
}

function mulberry32(seed: number): () => number {
    let t = seed >>> 0;
    return () => {
        t += 0x6d2b79f5;
        let r = Math.imul(t ^ (t >>> 15), 1 | t);
        r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
        return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
}

export function createPlayerBoardFromGivens(givens: number[][]): number[][] {
    return givens.map(row => [...row]);
}
