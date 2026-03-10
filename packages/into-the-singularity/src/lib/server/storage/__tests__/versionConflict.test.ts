import { describe, it, expect } from 'vitest';
import { throwIfVersionConflict, VersionConflictError } from '../GameStorage';
import { RemoteVersionConflictError } from '../versionConflict';

describe('throwIfVersionConflict', () => {
    it('throws VersionConflictError when error is RemoteVersionConflictError', () => {
        const error = new RemoteVersionConflictError('Conflict', 100, 200);
        expect(() => throwIfVersionConflict(error, 'game1', 100)).toThrow(VersionConflictError);
        try {
            throwIfVersionConflict(error, 'game1', 100);
        } catch (e) {
            expect(e).toBeInstanceOf(VersionConflictError);
            expect((e as VersionConflictError).gameId).toBe('game1');
            expect((e as VersionConflictError).expectedLastUpdateAt).toBe(100);
            expect((e as VersionConflictError).actualLastUpdateAt).toBe(200);
        }
    });

    it('uses error expectedLastUpdateAt/actualLastUpdateAt when provided', () => {
        const error = new RemoteVersionConflictError('Conflict', 10, 20);
        expect(() => throwIfVersionConflict(error, 'g')).toThrow(VersionConflictError);
        try {
            throwIfVersionConflict(error, 'g');
        } catch (e) {
            expect((e as VersionConflictError).expectedLastUpdateAt).toBe(10);
            expect((e as VersionConflictError).actualLastUpdateAt).toBe(20);
        }
    });

    it('does not throw for generic Error', () => {
        expect(() => throwIfVersionConflict(new Error('other'), 'game1')).not.toThrow();
    });

    it('does not throw for null or undefined', () => {
        expect(() => throwIfVersionConflict(null, 'game1')).not.toThrow();
        expect(() => throwIfVersionConflict(undefined, 'game1')).not.toThrow();
    });
});
