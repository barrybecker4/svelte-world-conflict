import { describe, expect, it } from 'vitest';
import { chooseAiMove, moveKey } from '../ai';
import { createInitialState } from '../rules';
import { cloneBarricadeState } from '../state';
import { handleSearchRequest, type WorkerSearchRequest, type WorkerSearchResponse } from './searchWorkerProtocol';
import { aiSearchTimeoutMs } from './testLimits';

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
    }, aiSearchTimeoutMs(2, 2));

    it('worker request payload is structured-cloneable after plain clone', () => {
        const state = createInitialState();
        const proxied = new Proxy(state, {});
        expect(() => structuredClone({ type: 'search', id: 1, state: proxied, depth: 2 })).toThrow();
        const request: WorkerSearchRequest = {
            type: 'search',
            id: 1,
            state: cloneBarricadeState(proxied),
            depth: 2
        };
        expect(() => structuredClone(request)).not.toThrow();
    });
});
