import { describe, expect, it } from 'vitest';
import { getRoomConnectionErrorCopy } from './roomConnectionErrorCopy';

describe('getRoomConnectionErrorCopy', () => {
    it('returns player-friendly copy without localhost or npm commands in production', () => {
        const copy = getRoomConnectionErrorCopy({ isDev: false });

        expect(copy.instructions).toBe('');
        expect(copy.offlineMessage).not.toMatch(/localhost|npm |ROOM process|room worker/i);
        expect(copy.gapLostMessage).not.toMatch(/localhost|npm |room worker/i);
        expect(copy.offlineMessage.toLowerCase()).toContain('unable to connect');
        expect(copy.gapLostMessage.toLowerCase()).toContain('lost connection');
    });

    it('keeps developer setup hints for local development', () => {
        const copy = getRoomConnectionErrorCopy({ isDev: true, localHost: 'localhost:8794' });

        expect(copy.offlineMessage).toContain('localhost:8794');
        expect(copy.offlineMessage).toContain('npm run dev');
        expect(copy.gapLostMessage).toMatch(/room worker/i);
        expect(copy.instructions).toContain('npm run dev -w snake');
    });
});
