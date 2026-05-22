import { describe, expect, it } from 'vitest';
import { shouldOfferExpand } from './sceneImageLogic';

describe('shouldOfferExpand', () => {
    it('offers expand when natural width exceeds rendered width by more than threshold', () => {
        expect(shouldOfferExpand({ width: 1200, height: 600 }, { width: 400, height: 200 })).toBe(true);
    });

    it('offers expand when natural height exceeds rendered height by more than threshold', () => {
        expect(shouldOfferExpand({ width: 400, height: 800 }, { width: 400, height: 200 })).toBe(true);
    });

    it('does not offer expand when rendered matches natural size', () => {
        expect(shouldOfferExpand({ width: 400, height: 200 }, { width: 400, height: 200 })).toBe(
            false
        );
    });

    it('ignores small sub-pixel discrepancies within the tolerance', () => {
        expect(shouldOfferExpand({ width: 401, height: 201 }, { width: 400, height: 200 })).toBe(
            false
        );
    });

    it('treats rendered being larger than natural as no-expand', () => {
        expect(shouldOfferExpand({ width: 100, height: 100 }, { width: 400, height: 400 })).toBe(
            false
        );
    });
});
