import type { AiDifficulty, BarricadeState, FullMove } from './types';
import { cloneBarricadeState } from './state';
import { runSearch } from './ai/runSearch';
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

/**
 * Same search as chooseAiMove, running in a module Worker so the UI stays responsive.
 * Requires Worker support — failures surface instead of falling back to a main-thread search.
 * State is plain-cloned before postMessage so Svelte $state proxies can be structured-cloned.
 */
export async function chooseAiMoveAsync(
    state: BarricadeState,
    depth: number,
    onProgress: (fraction: number) => void
): Promise<FullMove> {
    if (typeof Worker === 'undefined') {
        throw new Error('Barricade AI search requires Worker support');
    }
    const WorkerCtor = (await import('./ai/search.worker?worker')).default;
    const worker = new WorkerCtor();
    const id = nextSearchId++;
    const plain = cloneBarricadeState(state);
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
            reject(err.error ?? new Error(err.message || 'AI search worker failed'));
        };
        const request: WorkerSearchRequest = { type: 'search', id, state: plain, depth };
        worker.postMessage(request);
    });
}
