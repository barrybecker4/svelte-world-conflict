import { afterEach, describe, expect, it, vi } from 'vitest';
import { createGameRecord } from '#lib/server/gameCreation.js';
import { GameStorage } from '#lib/server/storage/GameStorage.js';
import { WebSocketNotifications } from '#lib/server/websocket/WebSocketNotifier.js';
import { POST as join } from './api/game/[gameId]/join/+server';
import { POST as leave } from './api/game/[gameId]/leave/+server';
import { POST as start } from './api/game/[gameId]/start/+server';

function setup() {
    let game = createGameRecord({
        playerName: 'Host',
        playerSlots: [
            { slotIndex: 0, type: 'Set', name: 'Host' },
            { slotIndex: 1, type: 'AI', difficulty: 'hard' },
            { slotIndex: 2, type: 'Open' },
            { slotIndex: 3, type: 'Open' }
        ]
    });
    const storage: GameStorage = Object.create(GameStorage.prototype);
    storage.loadGame = storage.loadPendingGame = async () => structuredClone(game);
    storage.saveGame = async (updated, expected) => {
        expect(expected).toBe(game.lastUpdateAt);
        updated.lastUpdateAt++;
        game = structuredClone(updated);
    };
    storage.deleteGame = vi.fn();
    vi.spyOn(GameStorage, 'create').mockReturnValue(storage);
    vi.spyOn(WebSocketNotifications, 'playerJoined').mockResolvedValue();
    vi.spyOn(WebSocketNotifications, 'playerLeft').mockResolvedValue();
    const notify = vi.spyOn(WebSocketNotifications, 'notifyLobbyRosterChange').mockResolvedValue();

    async function post(handler: typeof join | typeof leave | typeof start, body: object) {
        const response = await handler({
            params: { gameId: game.gameId },
            request: new Request('http://localhost', { method: 'POST', body: JSON.stringify(body) }),
            platform: {}
        } as never);
        expect(response.status).toBe(200);
        return response.json();
    }
    return { post, notify, current: () => game };
}

describe('Snake lobby endpoints', () => {
    afterEach(() => vi.restoreAllMocks());

    it('starts on the final human join with the configured AI', async () => {
        const { post, notify, current } = setup();
        expect(await post(join, { playerName: 'Sam' })).toMatchObject({ gameStarted: false });
        expect(await post(join, { playerName: 'Jo' })).toMatchObject({ gameStarted: true });
        expect(notify.mock.calls.map(([, started]) => started)).toEqual([false, true]);
        expect(current().status).toBe('ACTIVE');
        expect(current().players[1]).toMatchObject({ isAI: true, difficulty: 'hard' });
    });

    it('allows a transferred host to start early without moving seats', async () => {
        const { post, current } = setup();
        await post(join, { playerName: 'Sam' });
        await post(leave, { slotIndex: 0 });
        expect(current().pendingConfiguration?.hostSlotIndex).toBe(2);
        await post(start, { playerSlotIndex: 2 });
        expect(current().players[2]).toMatchObject({ name: 'Sam', isAI: false });
        expect(current().players.filter(p => p.isAI)).toHaveLength(3);
    });
});
