import { describe, expect, it } from 'vitest';
import { shouldPushRenderSnapshot } from './renderSnapshot';

describe('shouldPushRenderSnapshot', () => {
    it('returns true when tick advances', () => {
        expect(shouldPushRenderSnapshot({ tick: 1 }, { tick: 2 })).toBe(true);
    });

    it('returns false when tick unchanged', () => {
        expect(shouldPushRenderSnapshot({ tick: 5 }, { tick: 5 })).toBe(false);
    });

    it('returns false when prev is null', () => {
        expect(shouldPushRenderSnapshot(null, { tick: 1 })).toBe(false);
    });
});
