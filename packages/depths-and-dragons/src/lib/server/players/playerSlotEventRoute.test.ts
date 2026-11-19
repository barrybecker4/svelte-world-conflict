import { describe, expect, it, vi, beforeEach } from 'vitest';
import { createNewGameRecord } from '@dnd/game-core/lifecycle/initialState';
import { PLAYER_COLORS } from '@dnd/game-core/player/limits';
import { handlePlayerSlotEventRoute } from './playerSlotEventRoute';

const getGame = vi.fn();
const saveGame = vi.fn(async () => undefined);

vi.mock('#lib/server/storage/GameStorage.js', () => ({
    GameStorage: {
        create: vi.fn(() => ({ getGame, saveGame }))
    }
}));

vi.mock('#lib/server/websocket/WebSocketNotifier.js', () => ({
    wsNotifyEnv: vi.fn(() => undefined),
    WebSocketNotifications: {
        gameUpdate: vi.fn(async () => undefined)
    }
}));

describe('handlePlayerSlotEventRoute', () => {
    beforeEach(() => {
        getGame.mockReset();
        saveGame.mockReset();
        saveGame.mockResolvedValue(undefined);
    });

    it('returns 400 for invalid body', async () => {
        const response = await handlePlayerSlotEventRoute('dnd-test', { type: 'chat' }, {} as App.Platform);
        expect(response.status).toBe(400);
    });

    it('returns 404 when game not found', async () => {
        getGame.mockResolvedValue(null);
        const response = await handlePlayerSlotEventRoute(
            'dnd-missing',
            { playerId: '0', type: 'presence' },
            {} as App.Platform
        );
        expect(response.status).toBe(404);
    });

    it('returns 409 when slot not processable', async () => {
        const game = createNewGameRecord('dnd-test', 'Host', 1, PLAYER_COLORS);
        game.status = 'PENDING';
        getGame.mockResolvedValue(game);
        const response = await handlePlayerSlotEventRoute(
            'dnd-test',
            { playerId: '0', type: 'presence' },
            {} as App.Platform
        );
        expect(response.status).toBe(409);
    });

    it('returns ok for valid presence event', async () => {
        const game = createNewGameRecord('dnd-test', 'Host', 1, PLAYER_COLORS);
        game.status = 'ACTIVE';
        game.connectedSlots = { '0': true };
        getGame.mockResolvedValue(game);
        const response = await handlePlayerSlotEventRoute(
            'dnd-test',
            { playerId: '0', type: 'presence' },
            {} as App.Platform
        );
        expect(response.status).toBe(200);
        const body = (await response.json()) as { ok: boolean };
        expect(body.ok).toBe(true);
    });
});
