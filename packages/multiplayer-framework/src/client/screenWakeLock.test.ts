import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createScreenWakeLock } from './screenWakeLock';

describe('createScreenWakeLock', () => {
    let visibilityListeners: Array<() => void>;
    let mockDocument: {
        hidden: boolean;
        addEventListener: ReturnType<typeof vi.fn>;
        removeEventListener: ReturnType<typeof vi.fn>;
    };
    let releaseListeners: Array<() => void>;
    let mockSentinel: {
        released: boolean;
        release: ReturnType<typeof vi.fn>;
        addEventListener: ReturnType<typeof vi.fn>;
    };
    let request: ReturnType<typeof vi.fn>;

    beforeEach(() => {
        visibilityListeners = [];
        releaseListeners = [];
        mockDocument = {
            hidden: false,
            addEventListener: vi.fn((event: string, handler: () => void) => {
                if (event === 'visibilitychange') visibilityListeners.push(handler);
            }),
            removeEventListener: vi.fn((event: string, handler: () => void) => {
                if (event === 'visibilitychange') {
                    visibilityListeners = visibilityListeners.filter(h => h !== handler);
                }
            })
        };
        global.document = mockDocument as unknown as Document;

        mockSentinel = {
            released: false,
            release: vi.fn(async () => {
                mockSentinel.released = true;
                releaseListeners.forEach(l => l());
            }),
            addEventListener: vi.fn((type: string, listener: () => void) => {
                if (type === 'release') releaseListeners.push(listener);
            })
        };
        request = vi.fn(async () => mockSentinel);
        Object.defineProperty(global.navigator, 'wakeLock', {
            configurable: true,
            value: { request }
        });
    });

    afterEach(async () => {
        delete (global as { document?: Document }).document;
        Reflect.deleteProperty(global.navigator, 'wakeLock');
    });

    it('requests a screen wake lock when enabled', async () => {
        const lock = createScreenWakeLock();
        await lock.enable();
        expect(request).toHaveBeenCalledWith('screen');
        expect(lock.isEnabled()).toBe(true);
        await lock.disable();
        expect(mockSentinel.release).toHaveBeenCalledOnce();
        expect(lock.isEnabled()).toBe(false);
    });

    it('re-acquires when the tab becomes visible again', async () => {
        const lock = createScreenWakeLock();
        await lock.enable();
        expect(request).toHaveBeenCalledTimes(1);

        mockSentinel.released = true;
        releaseListeners.forEach(l => l());
        request.mockClear();

        mockDocument.hidden = false;
        visibilityListeners.forEach(h => h());
        await Promise.resolve();

        expect(request).toHaveBeenCalledWith('screen');
        await lock.disable();
    });

    it('is a no-op when Wake Lock API is missing', async () => {
        Reflect.deleteProperty(global.navigator, 'wakeLock');
        const lock = createScreenWakeLock();
        await expect(lock.enable()).resolves.toBeUndefined();
        expect(lock.isEnabled()).toBe(true);
        await lock.disable();
    });
});
