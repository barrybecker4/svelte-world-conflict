import { beforeEach, describe, expect, it, vi } from 'vitest';
import { POST as join } from '../../routes/api/game/[gameId]/join/+server';
import { POST as leave } from '../../routes/api/game/[gameId]/leave/+server';
import { VersionConflictError } from './storage/GameStateStoreClient';
import { createPlayerWithConfig } from '#lib/game/constants/playerConfigs.js';
import type { GameRecord } from './storage/types';

const storage = vi.hoisted(() => ({ getGame: vi.fn(), saveGameStrong: vi.fn(), deleteGame: vi.fn() }));
const ws = vi.hoisted(() => ({
    lobbyGameUpdated: vi.fn(), playerLeft: vi.fn(), gameStarted: vi.fn(), gameUpdate: vi.fn(), lobbyGameRemoved: vi.fn()
}));
vi.mock('#lib/server/storage/GameStorage.js', () => ({ GameStorage: { create: () => storage } }));
vi.mock('#lib/server/storage/GameStatsService.js', () => ({ GameStatsService: { create: () => ({ recordGameStarted: vi.fn() }) } }));
vi.mock('#lib/server/websocket/WebSocketNotifier.js', () => ({ WebSocketNotifications: ws }));
vi.mock('#lib/server/websocket/gameBroadcast.js', () => ({ broadcastGameSnapshot: vi.fn() }));
vi.mock('#lib/server/ai/aiTurnProcessingUtils.js', () => ({ processAiTurns: (gameState: unknown) => ({ gameState }) }));

function event(slotIndex: number, playerName: string) {
    return {
        params: { gameId: 'room' }, platform: { env: { GALACTOPOLY_KV: {} } },
        request: new Request('http://test/', { method: 'POST', body: JSON.stringify({ slotIndex, playerName }) })
    } as never;
}

describe('Galactopoly waiting room', () => {
    let game: GameRecord;
    beforeEach(() => {
        vi.clearAllMocks();
        game = {
            gameId: 'room', status: 'PENDING', createdAt: 1, lastUpdateAt: 42,
            players: [createPlayerWithConfig('Host', 0, false), createPlayerWithConfig('Bot', 1, true)],
            pendingConfiguration: { playerSlots: [
                { slotIndex: 0, type: 'Set', name: 'Host' }, { slotIndex: 1, type: 'AI' },
                { slotIndex: 2, type: 'Open' }, { slotIndex: 3, type: 'Open' }
            ] }
        };
        storage.getGame.mockImplementation(() => structuredClone(game));
        storage.saveGameStrong.mockImplementation((saved: GameRecord) => { game = saved; });
    });

    it('rejects a concurrent save with no substitute or broadcast', async () => {
        storage.saveGameStrong.mockRejectedValueOnce(new VersionConflictError('changed'));
        expect((await join(event(3, 'Ada'))).status).toBe(409);
        expect(storage.saveGameStrong).toHaveBeenCalledTimes(1);
        expect(ws.gameUpdate).not.toHaveBeenCalled();
    });

    it('preserves exact seats through the final join and auto-starts once', async () => {
        await join(event(3, 'Ada'));
        expect((await join(event(3, 'Bob'))).status).toBe(409);
        expect(game.players.find(p => p.slotIndex === 3)?.name).toBe('Ada');
        expect((await join(event(2, 'Bob'))).status).toBe(200);
        expect(game.status).toBe('ACTIVE');
        expect(ws.gameStarted).toHaveBeenCalledTimes(1);
        expect(ws.gameUpdate).toHaveBeenCalledTimes(2);
        expect(ws.lobbyGameRemoved).toHaveBeenCalledTimes(1);
    });

    it('reopens the host seat and closes after the last human leaves', async () => {
        await join(event(3, 'Ada'));
        const response = await leave(event(0, 'Host'));
        expect(await response.json()).toMatchObject({ game: { hostSlotIndex: 3 } });
        expect(game.pendingConfiguration?.playerSlots[0]).toEqual({ slotIndex: 0, type: 'Open' });
        await leave(event(3, 'Ada'));
        expect(storage.deleteGame).toHaveBeenCalledWith('room');
        expect(ws.gameUpdate).toHaveBeenLastCalledWith('room', expect.objectContaining({ status: 'COMPLETED' }));
        expect(ws.lobbyGameRemoved).toHaveBeenCalledTimes(1);
    });
});
