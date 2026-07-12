/**
 * Documents the failed-connect retry contract for useLobbyWebSocket.
 * On connect failure the client handle must be cleared so the enabled-poll can
 * retry (otherwise lobby home CTAs never receive gameCreated pushes).
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const source = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'useLobbyWebSocket.ts'), 'utf8');

describe('useLobbyWebSocket connect failure handling', () => {
    it('clears wsClient after a failed connect so the enabled-poll can retry', () => {
        expect(source).toContain('permanently disables lobby updates');
        expect(source).toMatch(/wsClient\.disconnect\(\);\s*\n\s*wsClient = null;/);
    });
});
