import { describe, expect, it } from 'vitest';
import { resolveSoundFileUrl } from '#lib/client/audio/soundFiles.js';

describe('resolveSoundFileUrl', () => {
    it('builds absolute URLs from origin + base', () => {
        expect(resolveSoundFileUrl('/', 'http://localhost:5189', 'sounds/splash-hit.wav')).toBe(
            'http://localhost:5189/sounds/splash-hit.wav'
        );
    });

    it('keeps relative path when origin is undefined (SSR)', () => {
        expect(resolveSoundFileUrl('/', undefined, 'sounds/flow-running.wav')).toBe(
            '/sounds/flow-running.wav'
        );
    });
});
