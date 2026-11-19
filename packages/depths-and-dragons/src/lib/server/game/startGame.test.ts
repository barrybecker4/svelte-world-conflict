import { describe, expect, it, vi } from 'vitest';
import { createNewGameRecord } from '@dnd/game-core/lifecycle/initialState';
import { PLAYER_COLORS } from '@dnd/game-core/player/limits';
import { assignSlotClaim } from '@dnd/game-core/player/slotClaims';
import { setPlayerSetup } from '@dnd/game-core/player/playerSetups';
import { handleStartGame } from './startGame';

function lobbyGameReady() {
    const game = createNewGameRecord('dnd-start', 'Host', 2, PLAYER_COLORS);
    assignSlotClaim(game, 0, 'host-claim');
    setPlayerSetup(game, 0, {
        characterName: 'Host',
        race: 'Human',
        charClass: 'Fighter',
        gender: 'Male'
    });
    setPlayerSetup(game, 1, {
        characterName: 'Guest',
        race: 'Elf',
        charClass: 'Wizard',
        gender: 'Female'
    });
    game.players[1] = { ...game.players[1]!, name: 'Guest' };
    assignSlotClaim(game, 1, 'guest-claim');
    return game;
}

vi.mock('#lib/server/storage/GameStorage.js', () => ({
    GameStorage: {
        create: vi.fn(() => ({
            getGame: vi.fn(async () => lobbyGameReady()),
            saveGame: vi.fn(async () => undefined)
        }))
    }
}));

vi.mock('#lib/server/websocket/WebSocketNotifier.js', () => ({
    wsNotifyEnv: vi.fn(() => undefined),
    WebSocketNotifications: {
        lobbyGameRemoved: vi.fn(async () => undefined),
        gameStarted: vi.fn(async () => undefined),
        gameUpdate: vi.fn(async () => undefined)
    }
}));

describe('handleStartGame', () => {
    it('rejects missing host auth', async () => {
        const response = await handleStartGame('dnd-start', {}, {} as App.Platform);
        expect(response.status).toBeGreaterThanOrEqual(400);
    });

    it('starts lobby when host is authorized', async () => {
        const response = await handleStartGame(
            'dnd-start',
            { hostSlotIndex: 0, claimId: 'host-claim' },
            {} as App.Platform
        );
        expect(response.status).toBe(200);
        const body = (await response.json()) as { game: { status: string } };
        expect(body.game.status).toBe('ACTIVE');
    });
});
