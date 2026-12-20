import { describe, expect, it } from 'vitest';
import { mergeGameUpdateIntoGames } from 'multiplayer-framework/shared';
import {
    createDndLobbyMergeOptions,
    mergeFetchedOpenGamesWithExisting,
    summaryToOpenGameDisplay,
    toOpenGameDisplay
} from './lobbyState';

describe('toOpenGameDisplay', () => {
    it('uses first player name as creator when present', () => {
        const display = toOpenGameDisplay({
            gameId: 'dnd-1',
            status: 'PENDING',
            playerCount: 1,
            maxPlayers: 3,
            createdAt: 100,
            players: [{ slotIndex: 0, name: '  Host  ' }]
        });
        expect(display.creator).toBe('Host');
    });

    it('falls back to raw creator field', () => {
        const display = toOpenGameDisplay({
            gameId: 'dnd-1',
            status: 'PENDING',
            playerCount: 0,
            maxPlayers: 3,
            createdAt: 100,
            creator: 'Scenario Host'
        });
        expect(display.creator).toBe('Scenario Host');
    });

    it('throws when gameId is missing', () => {
        expect(() => toOpenGameDisplay({ status: 'PENDING' })).toThrow('Open game row missing gameId');
    });
});

describe('summaryToOpenGameDisplay', () => {
    it('maps summary fields and prefers explicit creator', () => {
        const display = summaryToOpenGameDisplay({
            gameId: 'dnd-2',
            roomCode: 'ABCD',
            status: 'PENDING',
            playerCount: 2,
            maxPlayers: 4,
            createdAt: 200,
            creator: 'Listed Host',
            scenarioTitle: 'Lost Mine',
            difficulty: 'normal',
            players: [
                { slotIndex: 0, name: 'Alice' },
                { slotIndex: 1, name: 'Bob' }
            ]
        } as never);
        expect(display.creator).toBe('Listed Host');
        expect(display.roomCode).toBe('ABCD');
        expect(display.scenarioTitle).toBe('Lost Mine');
        expect(display.difficulty).toBe('normal');
    });
});

describe('createDndLobbyMergeOptions', () => {
    it('marks a slot taken when a player joins', () => {
        const current = [
            toOpenGameDisplay({
                gameId: 'dnd-1',
                roomCode: 'ABCD',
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
        expect(next[0].roomCode).toBe('ABCD');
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
        expect(merged.map(g => g.gameId)).toEqual(['dnd-new', 'dnd-old']);
    });
});
