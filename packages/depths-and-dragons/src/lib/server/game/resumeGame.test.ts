import { describe, expect, it, vi } from 'vitest';
import { createNewGameRecord } from '@dnd/game-core/lifecycle/initialState';
import { PLAYER_COLORS } from '@dnd/game-core/player/limits';
import { handleResumeGame } from './resumeGame';

function pausedGame() {
    const game = createNewGameRecord('dnd-resume', 'Host', 1, PLAYER_COLORS);
    game.status = 'PAUSED';
    return game;
}

vi.mock('#lib/server/storage/GameStorage.js', () => ({
    GameStorage: {
        create: vi.fn(() => ({
            getGame: vi.fn(async () => pausedGame()),
            saveGame: vi.fn(async () => undefined)
        }))
    }
}));

vi.mock('#lib/server/websocket/WebSocketNotifier.js', () => ({
    wsNotifyEnv: vi.fn(() => undefined),
    WebSocketNotifications: {
        resumeSession: vi.fn(async () => undefined),
        gameUpdate: vi.fn(async () => undefined)
    }
}));

vi.mock('#lib/server/auth/authConfig.js', () => ({
    getAuthKv: vi.fn(() => null),
    getDepthsAuthConfig: vi.fn(() => ({
        cookieName: 'bb4_auth_session',
        legacyCookieNames: ['dnd_auth_session'],
        sessionTtlSeconds: 3600,
        magicLinkTtlSeconds: 900,
        appBaseUrl: 'http://localhost:5177',
        appName: 'Test',
        requirePaidSubscription: false
    }))
}));

vi.mock('multiplayer-framework/server', () => ({
    requireActiveEntitlement: vi.fn(async () => ({ ok: true }))
}));

describe('handleResumeGame', () => {
    it('resumes paused game without host entitlement when no hostUserId', async () => {
        const response = await handleResumeGame('dnd-resume', {} as App.Platform);
        expect(response.status).toBe(200);
        const body = (await response.json()) as { game: { status: string } };
        expect(body.game.status).toBe('ACTIVE');
    });

    it('returns 503 when hostUserId set but auth KV missing', async () => {
        const { GameStorage } = await import('#lib/server/storage/GameStorage.js');
        vi.mocked(GameStorage.create).mockReturnValueOnce({
            getGame: vi.fn(async () => {
                const game = pausedGame();
                game.hostUserId = 'user-1';
                return game;
            }),
            saveGame: vi.fn(async () => undefined)
        } as unknown as ReturnType<typeof GameStorage.create>);

        const response = await handleResumeGame('dnd-resume', {} as App.Platform);
        expect(response.status).toBe(503);
    });
});
