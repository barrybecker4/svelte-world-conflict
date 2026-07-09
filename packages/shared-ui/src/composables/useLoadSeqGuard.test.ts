import { describe, expect, it } from 'vitest';
import { useLoadSeqGuard } from './useLoadSeqGuard.svelte';

describe('useLoadSeqGuard', () => {
    it('ignores stale loads after a newer load begins', () => {
        const { beginLoad, isCurrentLoad } = useLoadSeqGuard();
        const first = beginLoad();
        const second = beginLoad();
        expect(isCurrentLoad(first)).toBe(false);
        expect(isCurrentLoad(second)).toBe(true);
    });
});
