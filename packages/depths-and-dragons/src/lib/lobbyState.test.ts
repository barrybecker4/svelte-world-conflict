import { describe, expect, it } from 'vitest';
import {
    getGameRemovedIdFromMessage,
    getGameUpdatedFromMessage,
    getOptimisticGameFromMessage,
    mergeFetchedOpenGamesWithExisting,
    mergeGameUpdateIntoGames,
    mergeOptimisticIntoGames,
    toOpenGameDisplay
} from './lobbyState';

describe('mergeGameUpdateIntoGames', () => {
    it('marks a slot taken when a player joins', () => {
        const current = [
            toOpenGameDisplay({
                gameId: 'dnd-1',
                status: 'PENDING',
                playerCount: 1,
                maxPlayers: 3,
                createdAt: 100,
                players: [
                    { slotIndex: 0, name: 'Host' },
                    { slotIndex: 1, name: '' },
                    { slotIndex: 2, name: '' }
                ]
            })
        ];
        const next = mergeGameUpdateIntoGames(current, {
            gameId: 'dnd-1',
            status: 'PENDING',
            playerCount: 2,
            maxPlayers: 3,
            createdAt: 100,
            players: [
                { slotIndex: 0, name: 'Host' },
                { slotIndex: 1, name: 'Guest' },
                { slotIndex: 2, name: '' }
            ]
        });
        expect(next[0].players?.[1]?.name).toBe('Guest');
        expect(next[0].playerCount).toBe(2);
    });

    it('removes a game that is no longer in the lobby', () => {
        const current = [
            toOpenGameDisplay({
                gameId: 'dnd-1',
                status: 'PENDING',
                playerCount: 3,
                maxPlayers: 3,
                createdAt: 100
            })
        ];
        const next = mergeGameUpdateIntoGames(current, {
            gameId: 'dnd-1',
            status: 'ACTIVE',
            playerCount: 3,
            maxPlayers: 3,
            createdAt: 100
        });
        expect(next).toHaveLength(0);
    });
});

describe('lobby message parsers', () => {
    it('extracts gameUpdated payload', () => {
        const game = { gameId: 'dnd-1', status: 'PENDING', playerCount: 2, maxPlayers: 3, createdAt: 1 };
        expect(
            getGameUpdatedFromMessage({ type: 'lobbyUpdate', event: 'gameUpdated', game } as never)
        ).toEqual(game);
    });

    it('extracts gameRemoved id', () => {
        expect(
            getGameRemovedIdFromMessage({
                type: 'lobbyUpdate',
                event: 'gameRemoved',
                gameId: 'dnd-1'
            } as never)
        ).toBe('dnd-1');
    });

    it('extracts gameCreated payload', () => {
        const game = { gameId: 'dnd-2', status: 'PENDING', playerCount: 1, maxPlayers: 3, createdAt: 2 };
        expect(
            getOptimisticGameFromMessage({ type: 'lobbyUpdate', event: 'gameCreated', game } as never)
        ).toEqual(game);
    });
});

describe('mergeFetchedOpenGamesWithExisting', () => {
    it('keeps websocket-only rows when the list endpoint lags', () => {
        const current = [
            toOpenGameDisplay({
                gameId: 'dnd-new',
                status: 'PENDING',
                playerCount: 1,
                maxPlayers: 3,
                createdAt: 200
            })
        ];
        const fetched = [
            toOpenGameDisplay({
                gameId: 'dnd-old',
                status: 'PENDING',
                playerCount: 1,
                maxPlayers: 3,
                createdAt: 100
            })
        ];
        const merged = mergeFetchedOpenGamesWithExisting(current, fetched);
        expect(merged.map((g) => g.gameId)).toEqual(['dnd-new', 'dnd-old']);
    });
});

describe('mergeOptimisticIntoGames', () => {
    it('prepends a new game once', () => {
        const current = [
            toOpenGameDisplay({
                gameId: 'dnd-1',
                status: 'PENDING',
                playerCount: 1,
                maxPlayers: 3,
                createdAt: 100
            })
        ];
        const next = mergeOptimisticIntoGames(current, {
            gameId: 'dnd-2',
            status: 'PENDING',
            playerCount: 1,
            maxPlayers: 3,
            createdAt: 200
        });
        expect(next.map((g) => g.gameId)).toEqual(['dnd-2', 'dnd-1']);
        expect(mergeOptimisticIntoGames(next, {
            gameId: 'dnd-2',
            status: 'PENDING',
            playerCount: 1,
            maxPlayers: 3,
            createdAt: 200
        })).toEqual(next);
    });
});
