import type { BarricadeState, FullMove } from '../types';
import { aiThinkingFraction } from './thinking';
import { chooseBestMove, type SearchProgress } from './search';

export type SearchProgressFn = (fraction: number) => void;

export function progressToFraction(progress: SearchProgress): number {
    return aiThinkingFraction(progress.phase, progress.steps, progress.rootIndex, progress.rootCount);
}

/** Shared entry used by the main thread and the search worker. */
export function runSearch(
    state: BarricadeState,
    depth: number,
    onProgress?: SearchProgressFn
): FullMove {
    const result = chooseBestMove(state, depth, progress => {
        onProgress?.(progressToFraction(progress));
    });
    onProgress?.(1);
    return result.move;
}

export function runSearchWithScore(state: BarricadeState, depth: number) {
    return chooseBestMove(state, depth);
}
