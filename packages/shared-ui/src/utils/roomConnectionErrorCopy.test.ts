import { describe, expect, it } from 'vitest';
import { getRoomConnectionErrorCopy, shouldShowRoomConnectionDevHints } from './roomConnectionErrorCopy';

const SNAKE_CONFIG = {
    workspacePackage: 'snake',
    workerLabel: 'snake',
    localHost: 'localhost:8794'
} as const;

const WARFRONT_CONFIG = {
    workspacePackage: 'warfront',
    workerLabel: 'Warfront',
    localHost: 'localhost:8793'
} as const;

describe('shouldShowRoomConnectionDevHints', () => {
    it('honors an explicit override', () => {
        expect(shouldShowRoomConnectionDevHints(false)).toBe(false);
        expect(shouldShowRoomConnectionDevHints(true)).toBe(true);
    });
});

describe('getRoomConnectionErrorCopy', () => {
    it('returns player-friendly copy without localhost or npm commands in production', () => {
        const copy = getRoomConnectionErrorCopy(SNAKE_CONFIG, { isDev: false });

        expect(copy.instructions).toBe('');
        expect(copy.offlineMessage).not.toMatch(/localhost|npm |ROOM process|room worker/i);
        expect(copy.gapLostMessage).not.toMatch(/localhost|npm |room worker/i);
        expect(copy.offlineMessage.toLowerCase()).toContain('unable to connect');
        expect(copy.gapLostMessage.toLowerCase()).toContain('lost connection');
    });

    it('keeps developer setup hints for local development', () => {
        const copy = getRoomConnectionErrorCopy(SNAKE_CONFIG, { isDev: true });

        expect(copy.offlineMessage).toContain('localhost:8794');
        expect(copy.offlineMessage).toContain('npm run dev');
        expect(copy.offlineMessage).toContain('packages/snake');
        expect(copy.gapLostMessage).toMatch(/snake room worker/i);
        expect(copy.instructions).toContain('npm run dev -w snake');
    });

    it('parameterizes workspace package, worker label, and local host', () => {
        const copy = getRoomConnectionErrorCopy(
            {
                workspacePackage: 'web-hockey',
                workerLabel: 'Web Hockey',
                localHost: 'localhost:8795'
            },
            { isDev: true }
        );

        expect(copy.offlineMessage).toContain('localhost:8795');
        expect(copy.offlineMessage).toContain('packages/web-hockey');
        expect(copy.gapLostMessage).toContain('Web Hockey room worker');
        expect(copy.instructions).toContain('npm run dev -w web-hockey');
        expect(copy.instructions).toContain('Web Hockey room worker');
    });

    it('uses production copy for warfront room failures without localhost or npm', () => {
        const copy = getRoomConnectionErrorCopy(WARFRONT_CONFIG, { isDev: false });

        expect(copy.instructions).toBe('');
        expect(copy.offlineMessage).not.toMatch(/localhost|npm |8793/i);
        expect(copy.gapLostMessage).not.toMatch(/localhost|npm |warfront/i);
    });

    it('keeps warfront room-worker setup hints only for connection failures in development', () => {
        const copy = getRoomConnectionErrorCopy(WARFRONT_CONFIG, { isDev: true });

        expect(copy.instructions).toContain('npm run dev -w warfront');
        expect(copy.offlineMessage).toContain('localhost:8793');
        // Renderer init failures must pass instructions="" to ConnectionError so this
        // room-worker block never appears for non-connection errors.
        expect(copy.instructions).toMatch(/Warfront room worker/i);
    });
});
