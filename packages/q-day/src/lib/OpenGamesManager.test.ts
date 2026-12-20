import { afterEach, describe, expect, it, vi } from 'vitest';
import { get } from 'svelte/store';
import { goto } from '$app/navigation';
import { reroute } from '../hooks';
import { OpenGamesManager } from './OpenGamesManager.js';

vi.mock('$app/navigation', () => ({ goto: vi.fn() }));
vi.mock('shared-ui', async () => ({
    ...(await import('../../../shared-ui/src/lobby/createOpenGamesManager')),
    ...(await import('../../../shared-ui/src/utils/playPath'))
}));

afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
});

describe('Q-Day lobby seat selection', () => {
    async function joinLastSeat(response: Response) {
        const setItem = vi.fn();
        const request = vi.fn<typeof fetch>().mockResolvedValue(response);
        const tab = new Map<string, string>();
        vi.stubGlobal('window', {
            sessionStorage: {
                getItem: (key: string) => tab.get(key) ?? null,
                setItem: (key: string, value: string) => tab.set(key, value)
            }
        });
        vi.stubGlobal('localStorage', { getItem: () => 'Sam', setItem });
        vi.stubGlobal('fetch', request);
        const manager = new OpenGamesManager();
        const room = {
            gameId: 'room',
            createdAt: 0,
            playerCount: 1,
            maxPlayers: 4,
            players: [{ slotIndex: 0, name: 'Host' }]
        };
        const lastSeat = room.maxPlayers - 1;
        expect(manager.getSlotInfo(room, 1).canJoin).toBe(true);
        expect(manager.getSlotInfo(room, lastSeat).canJoin).toBe(true);

        await manager.joinGameInSlot(room.gameId, lastSeat);

        expect(request).toHaveBeenCalledTimes(1);
        const [url, init] = request.mock.calls[0];
        expect(url).toBe('/api/game/room/join');
        expect(JSON.parse(String(init?.body))).toEqual({ playerName: 'Sam', slotIndex: lastSeat });
        return { manager, setItem };
    }

    it('requests and saves the last seat even when earlier seats are open', async () => {
        const { manager, setItem } = await joinLastSeat(
            Response.json({ success: true, player: { slotIndex: 3, name: 'Sam' } })
        );

        expect(get(manager.error)).toBeNull();
        expect(JSON.parse(setItem.mock.calls[0][1]).playerSlotIndex).toBe(3);
        expect(goto).toHaveBeenCalledExactlyOnceWith(expect.stringMatching(/^\/play\/[^/]+$/));
        const url = new URL(vi.mocked(goto).mock.calls[0][0], 'https://example.org');
        expect(url.pathname).not.toContain('room');
        expect(reroute({ url })).toBe('/game/room');
    });

    it('reports a lost seat race without retrying, saving a seat or navigating', async () => {
        const { manager, setItem } = await joinLastSeat(Response.json({ error: 'Seat taken' }, { status: 409 }));

        expect(get(manager.error)).toBe('Seat taken');
        expect(setItem).not.toHaveBeenCalled();
        expect(goto).not.toHaveBeenCalled();
    });
});
