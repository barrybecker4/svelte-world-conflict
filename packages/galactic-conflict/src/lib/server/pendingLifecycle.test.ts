import { beforeEach, describe, expect, it, vi } from 'vitest';
import { POST as join } from '../../routes/api/game/[gameId]/join/+server';
import { POST as leave } from '../../routes/api/game/[gameId]/leave/+server';
import type { GameRecord } from './storage/types';
import { createRematchRecord } from '#lib/game/rematch.js';

const storage = vi.hoisted(() => ({ loadGame: vi.fn(), saveGame: vi.fn(), deleteGame: vi.fn() }));
const ws = vi.hoisted(() => ({
    notifyLobbyRosterChange: vi.fn(), playerJoined: vi.fn(), playerLeft: vi.fn(),
    gameStarted: vi.fn(), gameUpdate: vi.fn(), pendingGameUpdate: vi.fn(), lobbyGameRemoved: vi.fn()
}));
vi.mock('#lib/server/storage/GameStorage.js', () => ({ GameStorage: { create: () => storage } }));
vi.mock('#lib/server/websocket/WebSocketNotifier.js', () => ({ WebSocketNotifications: ws }));
vi.mock('#lib/server/websocket/gameBroadcast.js', () => ({ broadcastGameSnapshot: vi.fn() }));

function event(slotIndex: number, playerName: string) {
    return {
        params: { gameId: 'room' }, locals: {}, platform: {},
        request: new Request('http://test/', { method: 'POST', body: JSON.stringify({ slotIndex, playerName }) })
    } as never;
}

describe('Galactic waiting room', () => {
    let game: GameRecord;
    beforeEach(() => {
        vi.clearAllMocks();
        const players = ['Host', 'AI', 'Bob', 'Ada'].map((name, slotIndex) => ({ name, slotIndex, color: '#fff', isAI: slotIndex === 1 }));
        game = createRematchRecord({ players, gameType: 'MULTIPLAYER' } as GameRecord, 'room', 42, 0);
        storage.loadGame.mockResolvedValue(game);
    });

    it('honors an exact seat and waits for unconfirmed rematch humans', async () => {
        expect((await join(event(3, 'Ada'))).status).toBe(200);
        expect(game.players.find(p => p.slotIndex === 3)?.name).toBe('Ada');
        expect((await join(event(3, 'Another'))).status).toBe(409);
        await join(event(2, 'Bob'));
        expect(game.status).toBe('PENDING');
        expect(ws.notifyLobbyRosterChange).toHaveBeenCalledTimes(2);
        expect(ws.gameStarted).not.toHaveBeenCalled();
    });

    it('commits the final claim and activation together and sends a single start', async () => {
        delete game.rematchArrivedSlots;
        await join(event(2, 'Bob'));
        const response = await join(event(3, 'Ada'));
        expect(response.status).toBe(200);
        expect(storage.saveGame).toHaveBeenCalledTimes(2);
        expect(storage.saveGame).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'ACTIVE' }), 42);
        expect(ws.gameStarted).toHaveBeenCalledTimes(1);
        expect(ws.gameUpdate).toHaveBeenCalledTimes(1);
        expect(ws.lobbyGameRemoved).toHaveBeenCalledTimes(1);
    });

    it('retains seat numbers on transfer and closes with only AI remaining', async () => {
        await join(event(3, 'Ada'));
        expect((await leave(event(0, 'Host'))).status).toBe(200);
        expect(game.hostSlotIndex).toBe(3);
        expect(game.pendingConfiguration?.playerSlots[0].type).toBe('Open');
        await leave(event(3, 'Ada'));
        expect(storage.deleteGame).toHaveBeenCalledWith('room');
        expect(ws.pendingGameUpdate).toHaveBeenCalledWith(expect.objectContaining({ status: 'COMPLETED' }));
        expect(ws.lobbyGameRemoved).toHaveBeenCalledTimes(1);
    });
});
