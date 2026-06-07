import { describe, expect, it } from 'vitest';
import { mergeGameUpdateIntoGames } from 'multiplayer-framework/shared';
import {
    createDndLobbyMergeOptions,
    mergeFetchedOpenGamesWithExisting,
    toOpenGameDisplay
} from './lobbyState';

describe('createDndLobbyMergeOptions', () => {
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
            createDndLobbyMergeOptions()
        );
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
        const next = mergeGameUpdateIntoGames(
            current,
            {
                gameId: 'dnd-1',
                status: 'ACTIVE',
                playerCount: 3,
                maxPlayers: 3,
                createdAt: 100
            },
            createDndLobbyMergeOptions()
        );
        expect(next).toHaveLength(0);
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
