import { describe, expect, it } from 'vitest';
import {
    assertPendingVersionUnchanged,
    isPendingVersionConflict,
    PendingVersionConflictError,
    VersionConflictError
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

    it('matches VersionConflictError subclasses', () => {
        class GameVersionConflictError extends VersionConflictError {
            readonly gameId = 'g1';
        }
        expect(isPendingVersionConflict(new GameVersionConflictError(1, 2))).toBe(true);
    });

    it('rejects unrelated errors', () => {
        expect(isPendingVersionConflict(new Error('other'))).toBe(false);
    });

    it('rejects duck-typed errors without instanceof', () => {
        const err = new Error('conflict');
        err.name = 'VersionConflictError';
        expect(isPendingVersionConflict(err)).toBe(false);
    });
});
