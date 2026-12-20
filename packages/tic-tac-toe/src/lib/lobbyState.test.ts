import { describe, expect, it, vi } from 'vitest';
import { createNamedSeatLobbyReadyApplyJoin } from 'multiplayer-framework/server';
import { PLAYER_COLORS } from '#lib/game/constants.js';
import { createInitialState } from '#lib/game/logic.js';
import type { GameRecord, OpenGameInfo } from '#lib/game/types.js';
import {
    mergeFetchedOpenGamesWithExisting,
    summaryToOpenGameDisplay,
    toOpenGameDisplay
} from './lobbyState';
import type { OpenGameDisplay } from './OpenGamesManager';

function openGame(overrides: Partial<OpenGameInfo> = {}): OpenGameInfo {
    return {
        gameId: 'ttt-1',
        roomCode: 'ABCD',
        status: 'PENDING',
        createdAt: 1000,
        playerCount: 1,
        maxPlayers: 2,
        hostSlotIndex: 0,
        players: [
            { slotIndex: 0, name: 'Host', color: '#dc2626', isAI: false },
            { slotIndex: 1, name: '', color: '#2563eb', isAI: false }
        ],
        ...overrides
    };
}

describe('toOpenGameDisplay', () => {
    it('maps host seat to creator and preserves roomCode', () => {
        expect(toOpenGameDisplay(openGame())).toMatchObject({
            gameId: 'ttt-1',
            roomCode: 'ABCD',
            creator: 'Host',
            playerCount: 1,
            maxPlayers: 2,
            hostSlotIndex: 0
        });
    });

    it('falls back to playerCount from named seats when count is missing', () => {
        const display = toOpenGameDisplay(
            openGame({
                playerCount: undefined as unknown as number,
                players: [
                    { slotIndex: 0, name: 'A', color: '#dc2626', isAI: false },
                    { slotIndex: 1, name: 'B', color: '#2563eb', isAI: false }
                ]
            })
        );
        expect(display.playerCount).toBe(2);
        expect(display.creator).toBe('A');
    });
});

describe('summaryToOpenGameDisplay', () => {
    it('keeps roomCode on the named-seat lobby row', () => {
        const display = summaryToOpenGameDisplay({
            gameId: 'ttt-2',
            roomCode: 'WXYZ',
            status: 'PENDING',
            playerCount: 1,
            maxPlayers: 2,
            createdAt: 50,
            hostSlotIndex: 0,
            players: [
                { slotIndex: 0, name: 'Ada', color: '#dc2626', isAI: false },
                { slotIndex: 1, name: '', color: '#2563eb', isAI: false }
            ]
        });
        expect(display.roomCode).toBe('WXYZ');
        expect(display.gameId).toBe('ttt-2');
        expect(display.playerCount).toBe(1);
    });
});

describe('mergeFetchedOpenGamesWithExisting', () => {
    it('keeps pending local rows that the fetch has not returned yet', () => {
        const current: OpenGameDisplay[] = [
            {
                gameId: 'local-only',
                status: 'PENDING',
                creator: 'Me',
                playerCount: 1,
                maxPlayers: 2,
                createdAt: 1
            }
        ];
        const fetched: OpenGameDisplay[] = [
            {
                gameId: 'remote',
                status: 'PENDING',
                creator: 'Them',
                playerCount: 1,
                maxPlayers: 2,
                createdAt: 2
            }
        ];
        const merged = mergeFetchedOpenGamesWithExisting(current, fetched);
        expect(merged.map(g => g.gameId).sort()).toEqual(['local-only', 'remote']);
    });
});

describe('TTT lobby join activation', () => {
    function pendingGame(): GameRecord {
        const now = 1000;
        return {
            gameId: 'ttt-join',
            status: 'PENDING',
            players: [
                { slotIndex: 0, name: 'Host', color: PLAYER_COLORS[0], isAI: false },
                { slotIndex: 1, name: '', color: PLAYER_COLORS[1], isAI: false }
            ],
            tttState: createInitialState('ttt-join'),
            createdAt: now,
            lastMoveAt: now,
            lastUpdateAt: now,
            currentPlayerSlot: 0
        };
    }

    it('activates when the last empty seat is filled', () => {
        const applyJoin = createNamedSeatLobbyReadyApplyJoin<GameRecord, GameRecord['players'][number]>({
            colors: PLAYER_COLORS,
            activateGameFromLobby(game, now) {
                game.status = 'ACTIVE';
                game.lastMoveAt = now;
            },
            now: () => 5000
        });
        const game = pendingGame();
        applyJoin(game, 'Guest', 1);
        expect(game.players[1]?.name).toBe('Guest');
        expect(game.status).toBe('ACTIVE');
        expect(game.lastMoveAt).toBe(5000);
    });

    it('does not activate while an empty human seat remains', () => {
        const activate = vi.fn();
        const applyJoin = createNamedSeatLobbyReadyApplyJoin({
            colors: [...PLAYER_COLORS, '#111111'],
            activateGameFromLobby: activate
        });
        const game = {
            players: [
                { slotIndex: 0, name: 'Host', color: PLAYER_COLORS[0], isAI: false },
                { slotIndex: 1, name: '', color: PLAYER_COLORS[1], isAI: false },
                { slotIndex: 2, name: '', color: '#111111', isAI: false }
            ]
        };
        applyJoin(game, 'Guest', 1);
        expect(game.players[1]?.name).toBe('Guest');
        expect(activate).not.toHaveBeenCalled();
    });
});
