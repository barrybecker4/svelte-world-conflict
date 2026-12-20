import { describe, expect, it, vi } from 'vitest';
import { RemoteVersionConflictError } from '../../shared';
import { createNamedSeatLobbyReadyApplyJoin } from './namedSeatColorSeat';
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

    it('never falls back to another seat after losing an exact-seat race', async () => {
        const pending = {
            status: 'PENDING',
            lastUpdateAt: 100,
            players: [
                { slotIndex: 0, name: 'Host' },
                { slotIndex: 1, name: '' },
                { slotIndex: 2, name: '' }
            ]
        };
        const winner = structuredClone(pending);
        winner.players[2].name = 'Pat';
        winner.lastUpdateAt++;
        const saveGame = vi.fn().mockRejectedValue(new RemoteVersionConflictError(100, 101));
        const loadLobbyGame = vi.fn().mockResolvedValueOnce(pending).mockResolvedValue(winner);
        const notifyRosterChange = vi.fn();
        const join = createNamedSeatJoinHandler({
            createStorage: () => ({ loadLobbyGame, loadGame: vi.fn(), saveGame }),
            applyJoin: createNamedSeatLobbyReadyApplyJoin({
                colors: ['blue', 'red', 'green'],
                activateGameFromLobby: vi.fn()
            }),
            redactForResponse: game => game,
            notifyRosterChange
        });
        const post = (slotIndex: unknown) => join({
            params: { gameId: 'g1' },
            platform: {},
            request: new Request('http://localhost/join', {
                method: 'POST',
                body: JSON.stringify({ playerName: 'Ada', slotIndex })
            })
        });
        expect((await post('2')).status).toBe(400);
        expect(loadLobbyGame).not.toHaveBeenCalled();
        expect((await post(2)).status).toBe(409);
        expect(saveGame).toHaveBeenCalledOnce();
        expect(winner.players[1].name).toBe('');
        expect(notifyRosterChange).not.toHaveBeenCalled();
    });
});
