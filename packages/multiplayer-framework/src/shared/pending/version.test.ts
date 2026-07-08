import { describe, expect, it } from 'vitest';
import {
    assertPendingVersionUnchanged,
    isPendingVersionConflict,
    PendingVersionConflictError
} from './version';

describe('assertPendingVersionUnchanged', () => {
    it('throws when lastUpdateAt changed', () => {
        expect(() => assertPendingVersionUnchanged(100, { lastUpdateAt: 200 })).toThrow(PendingVersionConflictError);
    });

    it('passes when lastUpdateAt matches', () => {
        expect(() => assertPendingVersionUnchanged(100, { lastUpdateAt: 100 })).not.toThrow();
    });
});

describe('isPendingVersionConflict', () => {
    it('matches PendingVersionConflictError', () => {
        expect(isPendingVersionConflict(new PendingVersionConflictError(1, 2))).toBe(true);
    });

    it('matches Error with name VersionConflictError', () => {
        const err = new Error('conflict');
        err.name = 'VersionConflictError';
        expect(isPendingVersionConflict(err)).toBe(true);
    });

    it('rejects unrelated errors', () => {
        expect(isPendingVersionConflict(new Error('other'))).toBe(false);
    });
});
