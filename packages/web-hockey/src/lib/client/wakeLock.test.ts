import { describe, expect, it, vi } from 'vitest';
import { acquireWakeLock } from './wakeLock';

describe('acquireWakeLock', () => {
    it('returns a no-op release when Wake Lock API is missing', () => {
        const release = acquireWakeLock();
        expect(() => release()).not.toThrow();
    });

    it('no-ops when document is unavailable even if wakeLock exists', () => {
        Object.defineProperty(navigator, 'wakeLock', {
            configurable: true,
            value: { request: vi.fn() }
        });
        // Node vitest has no document — acquire must not throw.
        expect(() => acquireWakeLock()()).not.toThrow();
        Reflect.deleteProperty(navigator, 'wakeLock');
    });
});
