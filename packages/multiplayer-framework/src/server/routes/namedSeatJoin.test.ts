import { describe, expect, it, vi } from 'vitest';
import { createNamedSeatJoinHandler } from './namedSeatJoin';

describe('createNamedSeatJoinHandler', () => {
    function makeHandler(loadLobbyGame: ReturnType<typeof vi.fn>) {
        return createNamedSeatJoinHandler({
            createStorage: () => ({
                loadLobbyGame,
                loadGame: vi.fn(),
                saveGame: vi.fn()
            }),
            applyJoin: vi.fn(),
            redactForResponse: (game: unknown) => game,
            notifyRosterChange: vi.fn(async () => {})
        });
    }

    it('returns 503 when pending game has no players roster', async () => {
        const loadLobbyGame = vi.fn(async () => ({
            gameId: 'g1',
            status: 'PENDING',
            lastUpdateAt: 1
            // players intentionally missing
        }));
        const join = makeHandler(loadLobbyGame);

        const res = await join({
            params: { gameId: 'g1' },
            request: new Request('http://localhost/join', {
                method: 'POST',
                body: JSON.stringify({ playerName: 'Joiner' })
            }),
            platform: { env: {} }
        });

        expect(res.status).toBe(503);
        const body = (await res.json()) as { error?: string };
        expect(body.error).toMatch(/roster unavailable/i);
    });
});
