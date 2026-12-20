import { describe, expect, it, vi, beforeEach } from 'vitest';
import { createNewGameRecord } from '@dnd/game-core/lifecycle/initialState';
import { PLAYER_COLORS } from '@dnd/game-core/player/limits';
import type { GameRecord } from '@dnd/game-core/types';
import { handleJoinGame } from './joinGame';
import { handleLeaveGame } from './leaveGame';
import { WebSocketNotifications } from '../websocket/WebSocketNotifier';
import { assignSlotClaim } from '@dnd/game-core/player/slotClaims';
import { setPlayerSetup } from '@dnd/game-core/player/playerSetups';

const gameState = vi.hoisted(() => {
    let game: GameRecord | null = null;
    const storageMock = {
        deleteGame: vi.fn(async () => true),
        getGame: vi.fn(async () => game),
        saveGame: vi.fn(async (next: GameRecord) => {
            game = next;
        })
    };
    return {
        setGame(next: GameRecord) {
            game = next;
        },
        getGame() {
            return game;
        },
        storageMock
    };
});

vi.mock('#lib/server/storage/GameStorage.js', () => ({
    GameStorage: {
        create: vi.fn(() => gameState.storageMock)
    }
}));

vi.mock('#lib/server/storage/GameStatsService.js', () => ({
    GameStatsService: {
        create: vi.fn(() => ({ recordLobbyUpdate: vi.fn(async () => undefined) }))
    }
}));

vi.mock('#lib/server/websocket/WebSocketNotifier.js', () => ({
    wsNotifyEnv: vi.fn(() => undefined),
    WebSocketNotifications: {
        lobbyGameRemoved: vi.fn(async () => undefined),
        lobbyGameUpdated: vi.fn(async () => undefined),
        gameStarted: vi.fn(async () => undefined),
        gameUpdate: vi.fn(async () => undefined)
    }
}));

const guest = { characterName: 'Guest', race: 'Human', charClass: 'Fighter', gender: 'Male' } as const;
const platform = {} as App.Platform;

function lobby(seats: number) {
    const game = createNewGameRecord('dnd-join-test', 'Host', seats, PLAYER_COLORS);
    assignSlotClaim(game, 0, 'host-claim');
    setPlayerSetup(game, 0, { ...guest, characterName: 'Host' });
    return game;
}

describe('handleJoinGame', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        gameState.setGame(lobby(2));
        gameState.storageMock.getGame.mockClear();
        gameState.storageMock.saveGame.mockClear();
    });

    it('rejects invalid character setup', async () => {
        const response = await handleJoinGame('dnd-join-test', {}, {} as App.Platform);
        expect(response.status).toBe(400);
    });

    it('transfers hosting only to a verified eligible seat and releases the host claim and setup', async () => {
        const game = lobby(4);
        gameState.setGame(game);
        await handleJoinGame(game.gameId, { playerSetup: guest, slotIndex: 1 }, platform);
        const join = await handleJoinGame(game.gameId, {
            playerSetup: { ...guest, characterName: 'Next' }, slotIndex: 3, claimId: 'next-claim'
        }, platform, 'next-user');
        expect(join.status).toBe(200);
        expect(await join.text()).not.toContain('next-user');
        const denied = await handleLeaveGame(game.gameId, { slotIndex: 0, claimId: 'wrong' }, platform);
        expect(denied.status).toBe(403);
        const res = await handleLeaveGame(game.gameId, { slotIndex: 0, claimId: 'host-claim' }, platform);
        expect(res.status).toBe(200);
        expect(game).toMatchObject({ hostSlotIndex: 3, hostUserId: 'next-user' });
        expect(game.players[0]!.name).toBe('');
        expect(game.playerSetups?.[0]).toBeUndefined();
        expect(game.slotClaims?.[0]).toBeUndefined();
        expect(game.slotClaims?.[3]).toBe('next-claim');
        expect(WebSocketNotifications.gameUpdate).toHaveBeenCalledTimes(3);
        expect(WebSocketNotifications.lobbyGameUpdated).toHaveBeenCalledTimes(3);
    });

    it('closes when only guests remain', async () => {
        const game = lobby(3);
        gameState.setGame(game);
        await handleJoinGame(game.gameId, { playerSetup: guest }, platform);
        const res = await handleLeaveGame(game.gameId, { slotIndex: 0, claimId: 'host-claim' }, platform);
        expect(await res.json()).toMatchObject({ gameDeleted: true });
        expect(WebSocketNotifications.lobbyGameRemoved).toHaveBeenCalledTimes(1);
        expect(WebSocketNotifications.gameUpdate).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'COMPLETED' }), undefined);
    });

    it('joins a valid guest into lobby', async () => {
        const response = await handleJoinGame(
            'dnd-join-test',
            {
                playerSetup: {
                    characterName: 'Guest',
                    race: 'Human',
                    charClass: 'Fighter',
                    gender: 'Male'
                }
            },
            {} as App.Platform
        );
        expect(response.status).toBe(200);
        const body = (await response.json()) as { playerSlotIndex: number; started: boolean };
        expect(body.playerSlotIndex).toBe(1);
        expect(body.started).toBe(true);
        expect(gameState.getGame()?.players[1]?.name).toBe('Guest');
    });
});
