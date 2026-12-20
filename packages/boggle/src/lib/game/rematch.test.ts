import { describe, expect, it } from 'vitest';
import { createNewGameRecord } from './initialState';
import { activateGameFromLobby } from './startFromLobby';
import { PLAYER_COLORS, DEFAULT_ROUND_DURATION_MS } from './constants';
import { createRematchRecord, isSeatedPlayer, markRematchArrival } from './rematch';
import { beginPlayingPhase, advanceBogglePhases } from './phases';
import { linkRematchOnSource } from 'multiplayer-framework/shared';

describe('createRematchRecord', () => {
    it('auto-starts solo rematches', () => {
        const source = createNewGameRecord(
            'boggle-old',
            'Host',
            1,
            PLAYER_COLORS,
            DEFAULT_ROUND_DURATION_MS,
            5
        );
        activateGameFromLobby(source, Date.now());
        source.status = 'COMPLETED';
        const rematch = createRematchRecord(source, 'boggle-new-solo', Date.now());
        expect(rematch.status).toBe('ACTIVE');
        expect(rematch.boggle.roundDurationMs).toBe(DEFAULT_ROUND_DURATION_MS);
        expect(rematch.boggle.boardSize).toBe(5);
        expect(rematch.boggle.grid.length).toBe(5);
        expect(rematch.players[0]?.name).toBe('Host');
        expect(rematch.hostSlotIndex).toBe(0);
    });

    it('keeps multiplayer rematches pending until arrivals', () => {
        const source = createNewGameRecord(
            'boggle-old',
            'Host',
            2,
            PLAYER_COLORS,
            120_000,
            4
        );
        source.players[1] = { ...source.players[1]!, name: 'Guest' };
        activateGameFromLobby(source, Date.now());
        source.status = 'COMPLETED';
        const rematch = createRematchRecord(source, 'boggle-new-duo', Date.now());
        expect(rematch.status).toBe('PENDING');
        expect(rematch.rematchArrivedSlots).toEqual([]);
        expect(rematch.maxPlayers).toBe(2);
        expect(rematch.players.map(p => p.name)).toEqual(['Host', 'Guest']);
        expect(rematch.boggle.roundDurationMs).toBe(120_000);
        expect(rematch.boggle.boardSize).toBe(4);
        expect(rematch.boggle.grid).toEqual([]);
    });

    it('preserves empty seats when host started early', () => {
        const source = createNewGameRecord(
            'boggle-old',
            'Host',
            3,
            PLAYER_COLORS,
            DEFAULT_ROUND_DURATION_MS
        );
        source.players[1] = { ...source.players[1]!, name: 'Guest' };
        activateGameFromLobby(source, Date.now());
        source.status = 'COMPLETED';
        const rematch = createRematchRecord(source, 'boggle-new-three', Date.now());
        expect(rematch.maxPlayers).toBe(3);
        expect(rematch.players[2]?.name).toBe('');
        expect(rematch.status).toBe('PENDING');
    });
});

describe('markRematchArrival', () => {
    it('starts when every named seat has arrived', () => {
        const source = createNewGameRecord(
            'boggle-old',
            'Host',
            2,
            PLAYER_COLORS,
            DEFAULT_ROUND_DURATION_MS
        );
        source.players[1] = { ...source.players[1]!, name: 'Guest' };
        activateGameFromLobby(source, Date.now());
        source.status = 'COMPLETED';
        const rematch = createRematchRecord(source, 'boggle-new-duo', 1000);
        expect(rematch.status).toBe('PENDING');

        const first = markRematchArrival(rematch, 0, 1001);
        expect(first.started).toBe(false);
        expect(rematch.status).toBe('PENDING');
        expect(rematch.rematchArrivedSlots).toEqual([0]);

        const second = markRematchArrival(rematch, 1, 1002);
        expect(second.started).toBe(true);
        expect(rematch.status).toBe('ACTIVE');
        expect(rematch.boggle.grid.length).toBe(4);
    });

    it('ignores empty seats when deciding all-arrived', () => {
        const source = createNewGameRecord(
            'boggle-old',
            'Host',
            3,
            PLAYER_COLORS,
            DEFAULT_ROUND_DURATION_MS
        );
        source.players[1] = { ...source.players[1]!, name: 'Guest' };
        activateGameFromLobby(source, Date.now());
        source.status = 'COMPLETED';
        const rematch = createRematchRecord(source, 'boggle-new-three', 1000);

        markRematchArrival(rematch, 0, 1001);
        const second = markRematchArrival(rematch, 1, 1002);
        expect(second.started).toBe(true);
        expect(rematch.status).toBe('ACTIVE');
    });

    it('is idempotent for a slot that already arrived', () => {
        const source = createNewGameRecord(
            'boggle-old',
            'Host',
            2,
            PLAYER_COLORS,
            DEFAULT_ROUND_DURATION_MS
        );
        source.players[1] = { ...source.players[1]!, name: 'Guest' };
        activateGameFromLobby(source, Date.now());
        source.status = 'COMPLETED';
        const rematch = createRematchRecord(source, 'boggle-new-duo', 1000);
        markRematchArrival(rematch, 0, 1001);
        const again = markRematchArrival(rematch, 0, 1002);
        expect(again.started).toBe(false);
        expect(again.alreadyArrived).toBe(true);
        expect(rematch.rematchArrivedSlots).toEqual([0]);
    });
});

describe('isSeatedPlayer', () => {
    it('requires a named seat', () => {
        const game = createNewGameRecord(
            'boggle-g',
            'Host',
            2,
            PLAYER_COLORS,
            DEFAULT_ROUND_DURATION_MS
        );
        expect(isSeatedPlayer(game, 0)).toBe(true);
        expect(isSeatedPlayer(game, 1)).toBe(false);
    });
});

describe('rematch after results', () => {
    it('links rematch as soon as the round scores, without waiting for dwell', () => {
        const source = createNewGameRecord(
            'boggle-old',
            'Host',
            1,
            PLAYER_COLORS,
            60_000
        );
        beginPlayingPhase(source, 1_000);
        source.status = 'ACTIVE';
        advanceBogglePhases(source, 61_000);
        expect(source.status).toBe('COMPLETED');
        expect(source.boggle.phase).toBe('RESULTS');

        const linked = linkRematchOnSource(source, 0, 'boggle-new', 62_000, game => game.boggle.phase);
        expect(linked.ok).toBe(true);
        if (linked.ok) {
            expect(linked.data).toEqual({ rematchGameId: 'boggle-new', created: true });
        }
        expect(source.rematchGameId).toBe('boggle-new');
    });
});
