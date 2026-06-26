import { describe, expect, it } from 'vitest';
import { detectSeqGap, nextSeq, shouldApplySnapshot } from './seq';

describe('nextSeq', () => {
    it('increments from zero', () => {
        expect(nextSeq(0)).toBe(1);
        expect(nextSeq(42)).toBe(43);
    });
});

describe('shouldApplySnapshot', () => {
    it('rejects older seq', () => {
        expect(shouldApplySnapshot(10, 9)).toBe(false);
    });

    it('accepts newer seq', () => {
        expect(shouldApplySnapshot(10, 11)).toBe(true);
    });

    it('accepts equal seq by default', () => {
        expect(shouldApplySnapshot(10, 10)).toBe(true);
    });

    it('uses lastUpdateAt tie-break on equal seq', () => {
        expect(shouldApplySnapshot(5, 5, 100, 200)).toBe(false);
        expect(shouldApplySnapshot(5, 5, 300, 200)).toBe(true);
    });
});

describe('detectSeqGap', () => {
    it('detects duplicate', () => {
        expect(detectSeqGap(5, 5)).toEqual({ kind: 'duplicate' });
        expect(detectSeqGap(5, 3)).toEqual({ kind: 'duplicate' });
    });

    it('detects ok next seq', () => {
        expect(detectSeqGap(0, 1)).toEqual({ kind: 'ok' });
        expect(detectSeqGap(10, 11)).toEqual({ kind: 'ok' });
    });

    it('detects gap', () => {
        expect(detectSeqGap(0, 3)).toEqual({ kind: 'gap', missingFrom: 1 });
        expect(detectSeqGap(5, 8)).toEqual({ kind: 'gap', missingFrom: 6 });
    });
});
