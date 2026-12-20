// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mergeGameUpdateIntoGames } from 'multiplayer-framework/shared';
import { reroute } from '../../../../hooks';

const mocks = vi.hoisted(() => ({
    joinGame: vi.fn(),
    createGame: vi.fn(),
    saveGameCreator: vi.fn(),
    savePlayerSetupDraft: vi.fn(),
    goto: vi.fn(),
    logger: { error: vi.fn() }
}));

vi.mock('#lib/client/lobby/lobbyApi.js', async importOriginal => {
    const actual = (await importOriginal()) as object;
    return {
        ...actual,
        joinGame: mocks.joinGame,
        createGame: mocks.createGame
    };
});

vi.mock('#lib/client/stores/clientStorage.js', () => ({
    saveGameCreator: mocks.saveGameCreator,
    savePlayerSetupDraft: mocks.savePlayerSetupDraft
}));

vi.mock('$app/navigation', () => ({
    goto: mocks.goto
}));

vi.mock('multiplayer-framework/shared', async importOriginal => {
    const mod = await importOriginal<typeof import('multiplayer-framework/shared')>();
    return {
        ...mod,
        logger: mocks.logger
    };
});

import {
    createItsLobbyMergeOptions,
    isGameCreatedMessage,
    mergeFetchedLobbyGamesWithExisting,
    submitJoinGame,
    submitCreateGame,
    type LobbyGame
} from '../lobbyState';

afterEach(() => sessionStorage.clear());

function expectPlayNavigation(gameId: string) {
    expect(mocks.goto).toHaveBeenCalledExactlyOnceWith(expect.stringMatching(/^\/play\/[^/]+$/));
    const url = new URL(mocks.goto.mock.calls[0][0], location.origin);
    expect(url.pathname).not.toContain(gameId);
    expect(reroute({ url })).toBe(`/game/${gameId}`);
}

describe('isGameCreatedMessage', () => {
    it('matches optimistic gameCreated payloads', () => {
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

describe('createItsLobbyMergeOptions', () => {
    it('drops row when status is no longer PENDING', () => {
        const current: LobbyGame[] = [
            { gameId: 'its-1', status: 'PENDING', playerCount: 2, maxPlayers: 3, createdAt: 100 }
        ];
        const next = mergeGameUpdateIntoGames(
            current,
            {
                gameId: 'its-1',
                status: 'ACTIVE',
                playerCount: 2,
                maxPlayers: 3,
                createdAt: 100
            },
            createItsLobbyMergeOptions()
        );
        expect(next).toHaveLength(0);
    });

    it('preserves prior players when an update omits the players field', () => {
        const current: LobbyGame[] = [
            {
                gameId: 'its-1',
                status: 'PENDING',
                playerCount: 1,
                maxPlayers: 3,
                createdAt: 100,
                players: [{ slotIndex: 0, name: 'Host', playerId: 'h' }] as unknown as LobbyGame['players']
            }
        ];
        const next = mergeGameUpdateIntoGames(
            current,
            {
                gameId: 'its-1',
                status: 'PENDING',
                playerCount: 2,
                maxPlayers: 3,
                createdAt: 100
            },
            createItsLobbyMergeOptions()
        );
        expect(next[0].players).toEqual([{ slotIndex: 0, name: 'Host', playerId: 'h' }]);
        expect(next[0].playerCount).toBe(2);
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

describe('submitJoinGame', () => {
    beforeEach(() => {
        mocks.joinGame.mockReset();
        mocks.saveGameCreator.mockReset();
        mocks.goto.mockReset();
    });

    it('saves creator info and navigates on success', async () => {
        mocks.joinGame.mockResolvedValue({
            playerId: 'p1',
            playerSlotIndex: 1
        });
        const result = await submitJoinGame(
            'its-1',
            'Alice',
            {
                companyName: 'Acme',
                difficulty: 'normal'
            } as never,
            1
        );
        expect(result.error).toBeNull();
        expect(mocks.saveGameCreator).toHaveBeenCalledWith('its-1', {
            playerId: 'p1',
            playerSlotIndex: 1,
            playerName: 'Alice',
            isCreator: false
        });
        expectPlayNavigation('its-1');
    });

    it('returns error message on failure', async () => {
        mocks.joinGame.mockRejectedValue(new Error('Slot taken'));
        const result = await submitJoinGame(
            'its-1',
            'Alice',
            {
                companyName: 'Acme',
                difficulty: 'normal'
            } as never,
            1
        );
        expect(result.error).toBe('Slot taken');
        expect(mocks.goto).not.toHaveBeenCalled();
    });
});

describe('submitCreateGame', () => {
    beforeEach(() => {
        mocks.createGame.mockReset();
        mocks.saveGameCreator.mockReset();
        mocks.savePlayerSetupDraft.mockReset();
        mocks.goto.mockReset();
    });

    it('saves creator info and navigates on success', async () => {
        mocks.createGame.mockResolvedValue({
            gameId: 'its-new',
            playerId: 'p0',
            playerSlotIndex: 0
        });
        const playerSetup = { companyName: 'Acme', difficulty: 'normal' };
        const result = await submitCreateGame({ playerSetup } as never);
        expect(result.error).toBeNull();
        expect(mocks.savePlayerSetupDraft).toHaveBeenCalledWith(playerSetup);
        expectPlayNavigation('its-new');
    });
});
