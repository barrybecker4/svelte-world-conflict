import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
    joinGame: vi.fn(),
    createGame: vi.fn(),
    saveGameCreator: vi.fn(),
    savePlayerSetupDraft: vi.fn(),
    goto: vi.fn(),
    logger: { error: vi.fn() }
}));

vi.mock('$lib/client/lobby/lobbyApi', async importOriginal => {
    const actual = (await importOriginal()) as object;
    return {
        ...actual,
        joinGame: mocks.joinGame,
        createGame: mocks.createGame
    };
});

vi.mock('$lib/client/stores/clientStorage', () => ({
    saveGameCreator: mocks.saveGameCreator,
    savePlayerSetupDraft: mocks.savePlayerSetupDraft
}));

vi.mock('$app/navigation', () => ({
    goto: mocks.goto
}));

vi.mock('multiplayer-framework/shared', () => ({
    logger: mocks.logger
}));

import {
    getGameRemovedIdFromMessage,
    getGameUpdatedFromMessage,
    getOptimisticGameFromMessage,
    isGameCreatedMessage,
    mergeFetchedLobbyGamesWithExisting,
    mergeGameUpdateIntoGames,
    mergeOptimisticIntoGames,
    submitJoinGame,
    submitCreateGame,
    type LobbyGame,
    type GameCreatedPayload
} from '../lobbyState';

describe('getOptimisticGameFromMessage', () => {
    it('returns undefined when message is undefined', () => {
        expect(getOptimisticGameFromMessage(undefined)).toBeUndefined();
    });

    it('returns undefined when event is not gameCreated', () => {
        const message = { event: 'other', game: { gameId: 'its-1' } };
        expect(getOptimisticGameFromMessage(message as never)).toBeUndefined();
    });

    it('returns undefined when game is missing', () => {
        const message = { event: 'gameCreated' };
        expect(getOptimisticGameFromMessage(message as never)).toBeUndefined();
    });

    it('returns game when event is gameCreated and game is present', () => {
        const game = { gameId: 'its-1', status: 'PENDING', playerCount: 0, maxPlayers: 4, createdAt: 1 };
        const message = { event: 'gameCreated', game };
        expect(getOptimisticGameFromMessage(message as never)).toEqual(game);
    });
});

describe('isGameCreatedMessage', () => {
    it('matches getOptimisticGameFromMessage presence', () => {
        expect(isGameCreatedMessage(undefined)).toBe(false);
        expect(isGameCreatedMessage({ event: 'other', game: { gameId: 'its-1' } } as never)).toBe(false);
        expect(isGameCreatedMessage({ event: 'gameCreated' } as never)).toBe(false);
        expect(
            isGameCreatedMessage({
                event: 'gameCreated',
                game: { gameId: 'its-1', status: 'PENDING', playerCount: 0, maxPlayers: 4, createdAt: 1 }
            } as never)
        ).toBe(true);
    });
});

describe('getGameUpdatedFromMessage', () => {
    it('returns game when event is gameUpdated and game is present', () => {
        const game = { gameId: 'its-1', status: 'PENDING', playerCount: 2, maxPlayers: 3, createdAt: 1 };
        expect(getGameUpdatedFromMessage({ event: 'gameUpdated', game } as never)).toEqual(game);
    });

    it('returns undefined when event is not gameUpdated', () => {
        expect(getGameUpdatedFromMessage({ event: 'gameCreated', game: {} } as never)).toBeUndefined();
    });
});

describe('getGameRemovedIdFromMessage', () => {
    it('returns gameId for gameRemoved', () => {
        expect(getGameRemovedIdFromMessage({ event: 'gameRemoved', gameId: 'g1' } as never)).toBe('g1');
    });

    it('returns undefined when gameId missing', () => {
        expect(getGameRemovedIdFromMessage({ event: 'gameRemoved' } as never)).toBeUndefined();
    });
});

describe('mergeGameUpdateIntoGames', () => {
    it('replaces row when game is still PENDING', () => {
        const current: LobbyGame[] = [
            { gameId: 'its-1', status: 'PENDING', playerCount: 1, maxPlayers: 3, createdAt: 100, players: [] }
        ];
        const updated: LobbyGame = {
            gameId: 'its-1',
            status: 'PENDING',
            playerCount: 2,
            maxPlayers: 3,
            createdAt: 100,
            players: [{ slotIndex: 2, name: 'B' }]
        };
        const result = mergeGameUpdateIntoGames(current, updated);
        expect(result).toHaveLength(1);
        expect(result[0].playerCount).toBe(2);
    });

    it('drops row when status is no longer PENDING', () => {
        const current: LobbyGame[] = [
            { gameId: 'its-1', status: 'PENDING', playerCount: 2, maxPlayers: 3, createdAt: 100 }
        ];
        const updated: LobbyGame = {
            gameId: 'its-1',
            status: 'ACTIVE',
            playerCount: 2,
            maxPlayers: 3,
            createdAt: 100
        };
        expect(mergeGameUpdateIntoGames(current, updated)).toHaveLength(0);
    });

    it('preserves prior players when an update omits the players field', () => {
        const current: LobbyGame[] = [
            {
                gameId: 'its-1',
                status: 'PENDING',
                playerCount: 1,
                maxPlayers: 3,
                createdAt: 100,
                players: [{ slotIndex: 0, name: 'Host', playerId: 'h' }]
            }
        ];
        const updated: LobbyGame = {
            gameId: 'its-1',
            status: 'PENDING',
            playerCount: 2,
            maxPlayers: 3,
            createdAt: 100
        };
        const result = mergeGameUpdateIntoGames(current, updated);
        expect(result[0].players).toEqual([{ slotIndex: 0, name: 'Host', playerId: 'h' }]);
        expect(result[0].playerCount).toBe(2);
    });
});

describe('mergeFetchedLobbyGamesWithExisting', () => {
    it('keeps PENDING games from current when the fetch list omits them (KV lag)', () => {
        const wsOnly: LobbyGame = {
            gameId: 'its-new',
            status: 'PENDING',
            playerCount: 1,
            maxPlayers: 4,
            createdAt: 300
        };
        const current: LobbyGame[] = [wsOnly];
        const fetched: LobbyGame[] = [];
        const merged = mergeFetchedLobbyGamesWithExisting(current, fetched);
        expect(merged.map(g => g.gameId)).toEqual(['its-new']);
    });

    it('prefers fetched row when the same gameId appears in both', () => {
        const current: LobbyGame[] = [
            { gameId: 'its-1', status: 'PENDING', playerCount: 1, maxPlayers: 4, createdAt: 100 }
        ];
        const fetched: LobbyGame[] = [
            { gameId: 'its-1', status: 'PENDING', playerCount: 2, maxPlayers: 4, createdAt: 100 }
        ];
        const merged = mergeFetchedLobbyGamesWithExisting(current, fetched);
        expect(merged).toHaveLength(1);
        expect(merged[0].playerCount).toBe(2);
    });
});

describe('mergeOptimisticIntoGames', () => {
    it('appends optimistic game when not already in list', () => {
        const current: LobbyGame[] = [
            { gameId: 'its-1', status: 'PENDING', playerCount: 0, maxPlayers: 4, createdAt: 100 }
        ];
        const optimistic: LobbyGame = {
            gameId: 'its-2',
            status: 'PENDING',
            playerCount: 0,
            maxPlayers: 4,
            createdAt: 200
        };
        const result = mergeOptimisticIntoGames(current, optimistic);
        expect(result).toHaveLength(2);
        expect(result[0].gameId).toBe('its-2');
        expect(result[1].gameId).toBe('its-1');
    });

    it('returns same list when optimistic game id already present', () => {
        const current: LobbyGame[] = [
            { gameId: 'its-1', status: 'PENDING', playerCount: 0, maxPlayers: 4, createdAt: 100 }
        ];
        const optimistic: LobbyGame = {
            gameId: 'its-1',
            status: 'PENDING',
            playerCount: 1,
            maxPlayers: 4,
            createdAt: 100
        };
        const result = mergeOptimisticIntoGames(current, optimistic);
        expect(result).toBe(current);
        expect(result).toHaveLength(1);
    });
});

describe('submitJoinGame', () => {
    beforeEach(() => {
        mocks.joinGame.mockReset();
        mocks.saveGameCreator.mockReset();
        mocks.goto.mockReset();
        mocks.goto.mockResolvedValue(undefined);
    });

    it('saves creator and navigates on success', async () => {
        mocks.joinGame.mockResolvedValue({
            playerId: 'p1',
            playerSlotIndex: 0
        });
        const result = await submitJoinGame('its-1', 0, 'Alice', {} as never);
        expect(result.error).toBeNull();
        expect(mocks.saveGameCreator).toHaveBeenCalledWith('its-1', {
            playerId: 'p1',
            playerSlotIndex: 0,
            playerName: 'Alice',
            isCreator: false
        });
        expect(mocks.goto).toHaveBeenCalledWith('/game/its-1');
    });

    it('uses Player when playerName is empty', async () => {
        mocks.joinGame.mockResolvedValue({
            playerId: 'p1',
            playerSlotIndex: 0
        });
        await submitJoinGame('its-1', 0, '', {} as never);
        expect(mocks.saveGameCreator).toHaveBeenCalledWith(
            'its-1',
            expect.objectContaining({
                playerName: 'Player'
            })
        );
    });

    it('returns error and logs when joinGame throws', async () => {
        mocks.joinGame.mockRejectedValue(new Error('Server error'));
        const result = await submitJoinGame('its-1', 0, 'Alice', {} as never);
        expect(result.error).toBe('Server error');
        expect(mocks.saveGameCreator).not.toHaveBeenCalled();
        expect(mocks.goto).not.toHaveBeenCalled();
        expect(mocks.logger.error).toHaveBeenCalled();
    });
});

describe('submitCreateGame', () => {
    beforeEach(() => {
        mocks.createGame.mockReset();
        mocks.saveGameCreator.mockReset();
        mocks.savePlayerSetupDraft.mockReset();
        mocks.goto.mockReset();
        mocks.goto.mockResolvedValue(undefined);
    });

    it('saves creator and navigates on success', async () => {
        const payload = {
            playerSlots: [],
            config: {},
            playerSetup: { companyName: 'Acme' }
        } as unknown as GameCreatedPayload;
        mocks.createGame.mockResolvedValue({
            gameId: 'its-new',
            playerId: 'p1',
            playerSlotIndex: 0
        });
        const result = await submitCreateGame(payload);
        expect(result.error).toBeNull();
        expect(mocks.savePlayerSetupDraft).toHaveBeenCalledWith(payload.playerSetup);
        expect(mocks.saveGameCreator).toHaveBeenCalledWith('its-new', {
            playerId: 'p1',
            playerSlotIndex: 0,
            playerName: 'Acme',
            isCreator: true
        });
        expect(mocks.goto).toHaveBeenCalledWith('/game/its-new');
    });

    it('returns error when createGame throws', async () => {
        const payload = {
            playerSlots: [],
            config: {},
            playerSetup: { companyName: 'Acme' }
        } as unknown as GameCreatedPayload;
        mocks.createGame.mockRejectedValue(new Error('Create failed'));
        const result = await submitCreateGame(payload);
        expect(result.error).toBe('Create failed');
        expect(mocks.goto).not.toHaveBeenCalled();
        expect(mocks.logger.error).toHaveBeenCalled();
    });
});
