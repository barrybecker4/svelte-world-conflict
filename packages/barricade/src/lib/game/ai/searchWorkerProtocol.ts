import type { BarricadeState, FullMove } from '../types';
import { runSearch } from './runSearch';

export type WorkerSearchRequest = {
    type: 'search';
    id: number;
    state: BarricadeState;
    depth: number;
};

export type WorkerSearchResponse =
    | { type: 'progress'; id: number; fraction: number }
    | { type: 'result'; id: number; move: FullMove }
    | { type: 'error'; id: number; message: string };

/** Shared handler so unit tests can exercise the worker protocol without a Worker. */
export function handleSearchRequest(
    msg: WorkerSearchRequest,
    post: (response: WorkerSearchResponse) => void
): void {
    if (msg.type !== 'search') return;
    try {
        const move = runSearch(msg.state, msg.depth, fraction => {
            post({ type: 'progress', id: msg.id, fraction });
        });
        post({ type: 'result', id: msg.id, move });
    } catch (e) {
        const message = e instanceof Error ? e.message : 'AI search failed';
        post({ type: 'error', id: msg.id, message });
    }
}
