import { describe, expect, it } from 'vitest';
import { chooseAiMove, moveKey } from '../ai';
import { createInitialState } from '../rules';
import { handleSearchRequest, type WorkerSearchResponse } from './searchWorkerProtocol';

describe('search worker entry', () => {
    it('handleSearchRequest matches sync chooseAiMove at depth 2', () => {
        const state = createInitialState();
        const syncMove = chooseAiMove(state, 2);
        const messages: WorkerSearchResponse[] = [];
        handleSearchRequest({ type: 'search', id: 1, state, depth: 2 }, msg => messages.push(msg));
        const result = messages.find(msg => msg.type === 'result');
        expect(result?.type).toBe('result');
        if (result?.type === 'result') {
            expect(moveKey(result.move)).toBe(moveKey(syncMove));
        }
        expect(messages.some(msg => msg.type === 'progress')).toBe(true);
    }, 10_000);
});
