import { describe, expect, it } from 'vitest';
import type { LobbyGameSummary } from '../protocol';
import {
    defaultIsPendingLobby,
    defaultPreserveLobbySummaryFields,
    getGameRemovedIdFromMessage,
    getGameUpdatedFromMessage,
    getOptimisticGameFromMessage,
    mergeFetchedWithExisting,
    mergeGameUpdateIntoGames,
    mergeOptimisticIntoGames,
    reduceLobbyGames,
    sortLobbyGamesByCreatedAtDesc
} from './lobbyState';

type TestLobbyGame = LobbyGameSummary & {
    players?: Array<{ slotIndex: number; name: string; playerId?: string }>;
};

const baseOptions = {
    isStillInLobby: defaultIsPendingLobby,
    sortGames: sortLobbyGamesByCreatedAtDesc,
    summaryToGame: (summary: LobbyGameSummary) => summary as TestLobbyGame,
    shouldKeepFetchedExtra: (game: TestLobbyGame) => game.status === 'PENDING'
};

describe('getOptimisticGameFromMessage', () => {
    it('returns undefined when message is undefined', () => {
        expect(getOptimisticGameFromMessage(undefined)).toBeUndefined();
    });

    it('returns game when event is gameCreated and game is present', () => {
        const game = {
            gameId: 'wc-1',
            status: 'PENDING',
            playerCount: 0,
            maxPlayers: 4,
            createdAt: 1
        };
        expect(getOptimisticGameFromMessage({ type: 'lobbyUpdate', event: 'gameCreated', game } as never)).toEqual(
            game
        );
    });
});

describe('defaultPreserveLobbySummaryFields', () => {
    type TankPlayer = { slotIndex: number; name: string };
    type TankPendingConfig = {
        playerSlots: Array<{ slotIndex: number; type: string; name?: string }>;
        settings: { mapId: string };
    };

    it('merges typed pendingConfiguration without losing playerSlots', () => {
        type TankSummary = LobbyGameSummary<TankPlayer, TankPendingConfig>;
        const prev: TankSummary = {
            gameId: 'tb-1',
            status: 'PENDING',
            playerCount: 1,
            maxPlayers: 2,
            createdAt: 100,
            pendingConfiguration: {
                playerSlots: [
                    { slotIndex: 0, type: 'Set', name: 'Host' },
                    { slotIndex: 1, type: 'Open' }
                ],
                settings: { mapId: 'arena-classic' }
            }
        };
        const updated: TankSummary = {
            gameId: 'tb-1',
            status: 'PENDING',
            playerCount: 1,
            maxPlayers: 2,
            createdAt: 100,
            pendingConfiguration: {
                playerSlots: [
                    { slotIndex: 0, type: 'Set', name: 'Host' },
                    { slotIndex: 1, type: 'Open' }
                ],
                settings: { mapId: 'arena-open' }
            }
        };
        const partialUpdate: TankSummary = {
            ...updated,
            pendingConfiguration: { settings: { mapId: 'arena-open' } } as TankPendingConfig
        };

        expect(defaultPreserveLobbySummaryFields(prev, partialUpdate).pendingConfiguration).toEqual({
            playerSlots: [
                { slotIndex: 0, type: 'Set', name: 'Host' },
                { slotIndex: 1, type: 'Open' }
            ],
            settings: { mapId: 'arena-open' }
        });
    });
});

describe('mergeGameUpdateIntoGames', () => {
    it('marks a slot taken when a player joins', () => {
        const current: TestLobbyGame[] = [
            {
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
            }
        ];
        const next = mergeGameUpdateIntoGames(
            current,
            {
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
            },
            baseOptions
        );
        expect(next[0].players?.[1]?.name).toBe('Guest');
        expect(next[0].playerCount).toBe(2);
    });

    it('drops row when status is no longer in lobby', () => {
        const current: TestLobbyGame[] = [
            {
                gameId: 'dnd-1',
                status: 'PENDING',
                playerCount: 3,
                maxPlayers: 3,
                createdAt: 100
            }
        ];
        const next = mergeGameUpdateIntoGames(
            current,
            {
                gameId: 'dnd-1',
                status: 'ACTIVE',
                playerCount: 3,
                maxPlayers: 3,
                createdAt: 100
            },
            baseOptions
        );
        expect(next).toHaveLength(0);
    });

    it('preserves prior players when an update omits the players field', () => {
        const current: TestLobbyGame[] = [
            {
                gameId: 'its-1',
                status: 'PENDING',
                playerCount: 1,
                maxPlayers: 3,
                createdAt: 100,
                players: [{ slotIndex: 0, name: 'Host', playerId: 'h' }]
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
            {
                ...baseOptions,
                preserveOnUpdate: defaultPreserveLobbySummaryFields
            }
        );
        expect(next[0].players).toEqual([{ slotIndex: 0, name: 'Host', playerId: 'h' }]);
        expect(next[0].playerCount).toBe(2);
    });

    it('preserves playerSlots when an update sends partial pendingConfiguration', () => {
        const current: TestLobbyGame[] = [
            {
                gameId: 'tb-1',
                status: 'PENDING',
                playerCount: 1,
                maxPlayers: 2,
                createdAt: 100,
                players: [{ slotIndex: 0, name: 'Host' }],
                pendingConfiguration: {
                    playerSlots: [
                        { slotIndex: 0, type: 'Set', name: 'Host' },
                        { slotIndex: 1, type: 'Open' }
                    ],
                    settings: { mapId: 'arena-classic' }
                }
            }
        ];
        const next = mergeGameUpdateIntoGames(
            current,
            {
                gameId: 'tb-1',
                status: 'PENDING',
                playerCount: 1,
                maxPlayers: 2,
                createdAt: 100,
                pendingConfiguration: {
                    settings: { mapId: 'arena-open' }
                }
            },
            {
                ...baseOptions,
                preserveOnUpdate: defaultPreserveLobbySummaryFields
            }
        );
        expect(next[0].pendingConfiguration).toEqual({
            playerSlots: [
                { slotIndex: 0, type: 'Set', name: 'Host' },
                { slotIndex: 1, type: 'Open' }
            ],
            settings: { mapId: 'arena-open' }
        });
    });
});

describe('mergeFetchedWithExisting', () => {
    it('keeps websocket-only rows when the list endpoint lags', () => {
        const current: TestLobbyGame[] = [
            {
                gameId: 'dnd-new',
                status: 'PENDING',
                playerCount: 1,
                maxPlayers: 3,
                createdAt: 200
            }
        ];
        const fetched: TestLobbyGame[] = [
            {
                gameId: 'dnd-old',
                status: 'PENDING',
                playerCount: 1,
                maxPlayers: 3,
                createdAt: 100
            }
        ];
        const merged = mergeFetchedWithExisting(current, fetched, baseOptions);
        expect(merged.map(g => g.gameId)).toEqual(['dnd-new', 'dnd-old']);
    });
});

describe('mergeOptimisticIntoGames', () => {
    it('prepends a new game once', () => {
        const current: TestLobbyGame[] = [
            {
                gameId: 'dnd-1',
                status: 'PENDING',
                playerCount: 1,
                maxPlayers: 3,
                createdAt: 100
            }
        ];
        const next = mergeOptimisticIntoGames(
            current,
            {
                gameId: 'dnd-2',
                status: 'PENDING',
                playerCount: 1,
                maxPlayers: 3,
                createdAt: 200
            },
            baseOptions
        );
        expect(next.map(g => g.gameId)).toEqual(['dnd-2', 'dnd-1']);
        expect(
            mergeOptimisticIntoGames(
                next,
                {
                    gameId: 'dnd-2',
                    status: 'PENDING',
                    playerCount: 1,
                    maxPlayers: 3,
                    createdAt: 200
                },
                baseOptions
            )
        ).toEqual(next);
    });
});

describe('reduceLobbyGames', () => {
    it('returns fallback when message is undefined', () => {
        expect(reduceLobbyGames([], undefined, baseOptions)).toEqual({ type: 'fallback' });
    });

    it('removes a game on gameRemoved', () => {
        const current: TestLobbyGame[] = [
            {
                gameId: 'wc-1',
                status: 'PENDING',
                playerCount: 1,
                maxPlayers: 4,
                createdAt: 100
            },
            {
                gameId: 'wc-2',
                status: 'PENDING',
                playerCount: 1,
                maxPlayers: 4,
                createdAt: 200
            }
        ];
        const result = reduceLobbyGames(
            current,
            {
                type: 'lobbyUpdate',
                event: 'gameRemoved',
                gameId: 'wc-1'
            } as never,
            baseOptions
        );
        expect(result).toEqual({
            type: 'games',
            games: [current[1]]
        });
    });
});

describe('lobby message parsers', () => {
    it('extracts gameUpdated payload', () => {
        const game = {
            gameId: 'dnd-1',
            status: 'PENDING',
            playerCount: 2,
            maxPlayers: 3,
            createdAt: 1
        };
        expect(getGameUpdatedFromMessage({ type: 'lobbyUpdate', event: 'gameUpdated', game } as never)).toEqual(game);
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
});
