/**
 * Home lobby live updates rely on the shared WebSocket worker.
 * Create → lobbyGameCreated → lobbyUpdate must work without HTTP polling.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const dir = dirname(fileURLToPath(import.meta.url));
const pageSource = readFileSync(join(dir, '+page.svelte'), 'utf8');
const packageJson = JSON.parse(readFileSync(join(dir, '../../package.json'), 'utf8')) as {
    scripts: Record<string, string>;
};

describe('web-hockey home lobby WebSocket', () => {
    it('subscribes via useLobbyWebSocket and does not poll as a notify fallback', () => {
        expect(pageSource).toContain('useLobbyWebSocket');
        expect(pageSource).not.toContain('useLobbyPolling');
    });

    it('provides a dev:full script that starts the shared WebSocket worker', () => {
        expect(packageJson.scripts['dev:full']).toMatch(/dev:websocket/);
    });
});
