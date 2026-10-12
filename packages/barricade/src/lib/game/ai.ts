import type { AiDifficulty, BarricadeState, FullMove } from './types';
import { fallbackMove, generateCandidatesAsync } from './ai/candidates';
import { createSearchContext, makeFullMove, unmakeFullMove } from './ai/scratch';
import { minimaxAsync } from './ai/search';
import { runSearch } from './ai/runSearch';
import { aiThinkingFraction, yieldToPaint } from './ai/thinking';
import type { WorkerSearchRequest, WorkerSearchResponse } from './ai/searchWorkerProtocol';

export { aiThinkingFraction } from './ai/thinking';
export { generateCandidates, moveKey } from './ai/candidates';
export { runSearch, runSearchWithScore } from './ai/runSearch';

export function depthFor(difficulty: AiDifficulty): number {
    if (difficulty === 'easy') return 1;
    if (difficulty === 'hard') return 3;
    return 2;
}

export function chooseAiMove(state: BarricadeState, depth: number): FullMove {
    return runSearch(state, depth);
}

let nextSearchId = 1;

async function chooseAiMoveInWorker(
    state: BarricadeState,
    depth: number,
    onProgress: (fraction: number) => void
): Promise<FullMove> {
    const WorkerCtor = (await import('./ai/search.worker?worker')).default;
    const worker = new WorkerCtor();
    const id = nextSearchId++;
    return new Promise((resolve, reject) => {
        const cleanup = () => {
            worker.onmessage = null;
            worker.onerror = null;
            worker.terminate();
        };
        worker.onmessage = (event: MessageEvent<WorkerSearchResponse>) => {
            const msg = event.data;
            if (msg.id !== id) return;
            if (msg.type === 'progress') {
                onProgress(msg.fraction);
                return;
            }
            cleanup();
            if (msg.type === 'result') {
                onProgress(1);
                resolve(msg.move);
            } else {
                reject(new Error(msg.message));
            }
        };
        worker.onerror = err => {
            cleanup();
            reject(err.error ?? new Error(err.message));
        };
        const request: WorkerSearchRequest = { type: 'search', id, state, depth };
        worker.postMessage(request);
    });
}

/** Async search with yields so the UI can paint when Workers are unavailable. */
async function chooseAiMoveAsyncMain(
    state: BarricadeState,
    depth: number,
    onProgress: (fraction: number) => void
): Promise<FullMove> {
    let phase: 'preparing' | 'searching' = 'preparing';
    let steps = 0;
    let rootIndex = 0;
    let rootCount = 1;
    let sinceYield = 0;

    const report = () => onProgress(aiThinkingFraction(phase, steps, rootIndex, rootCount));
    const tick = async () => {
        steps += 1;
        report();
        sinceYield += 1;
        if (sinceYield >= 16) {
            sinceYield = 0;
            await yieldToPaint();
        }
    };

    onProgress(0);
    await yieldToPaint();

    const ctx = createSearchContext(state);
    const moves = await generateCandidatesAsync(ctx, tick);
    if (moves.length === 0) {
        const fallback = fallbackMove(state);
        if (!fallback) throw new Error('No legal move');
        onProgress(1);
        return fallback;
    }

    phase = 'searching';
    rootCount = moves.length;
    steps = 0;
    report();
    await yieldToPaint();

    const maximizing = ctx.state.currentPlayer === 0;
    let best = moves[0];
    let bestScore = maximizing ? -Infinity : Infinity;
    let alpha = -Infinity;
    let beta = Infinity;
    for (let i = 0; i < moves.length; i++) {
        rootIndex = i;
        steps = 0;
        report();
        const move = moves[i];
        const undo = makeFullMove(ctx, move);
        const score = await minimaxAsync(ctx, depth - 1, alpha, beta, tick);
        unmakeFullMove(ctx, undo);
        if (maximizing) {
            if (score > bestScore) {
                bestScore = score;
                best = move;
            }
            if (score > alpha) alpha = score;
        } else if (score < bestScore) {
            bestScore = score;
            best = move;
            if (score < beta) beta = score;
        } else if (score < beta) {
            beta = score;
        }
        rootIndex = i + 1;
        steps = 0;
        report();
        await yieldToPaint();
    }
    onProgress(1);
    return best;
}

/** Same search as chooseAiMove; prefers a Worker so the UI stays responsive. */
export async function chooseAiMoveAsync(
    state: BarricadeState,
    depth: number,
    onProgress: (fraction: number) => void
): Promise<FullMove> {
    if (typeof Worker !== 'undefined') {
        try {
            return await chooseAiMoveInWorker(state, depth, onProgress);
        } catch {
            // Fall through to main-thread async search.
        }
    }
    return chooseAiMoveAsyncMain(state, depth, onProgress);
}
