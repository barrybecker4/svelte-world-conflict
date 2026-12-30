import { describe, it, expect, beforeEach } from 'vitest';
import { createNewGameRecord } from '#lib/game/lobby/initialState.js';
import { activateGameFromLobby } from '#lib/game/lobby/startFromLobby.js';
import { redactGameForSlot } from '#lib/game/redact.js';
import {
    decideStallSync,
    mergeRemoteGameUpdate,
    rackLooksRedacted
} from './remoteGameSync';
import type { GameRecord } from '#lib/game/types.js';

describe('remoteGameSync', () => {
    let game: GameRecord;

    beforeEach(() => {
        game = createNewGameRecord('babble-sync', 'Alice', {
            maxPlayers: 2,
            playMode: 'turn',
            hintsEnabled: false,
            turnSeconds: null
        });
        game.players[1].name = 'Bob';
        activateGameFromLobby(game, 1_000);
        game.lastUpdateAt = 1_000;
    });

    it('detects redacted racks', () => {
        expect(rackLooksRedacted([{ id: '1', letter: 'A' }])).toBe(false);
        expect(rackLooksRedacted([{ id: '1', letter: '?' }])).toBe(true);
    });

    it('preserves the viewer rack when the wire payload redacts it', () => {
        const local = structuredClone(game);
        const ownRack = local.babble.racks['0'];
        expect(ownRack?.length).toBeGreaterThan(0);
        expect(ownRack!.every(t => t.letter !== '?')).toBe(true);

        const wire = redactGameForSlot(
            {
                ...local,
                lastUpdateAt: 2_000,
                babble: {
                    ...local.babble,
                    scores: { ...local.babble.scores, '1': 12 },
                    currentPlayerSlot: 1
                }
            },
            null
        );

        const merged = mergeRemoteGameUpdate(local, wire, 0);
        expect(merged.lastUpdateAt).toBe(2_000);
        expect(merged.babble.currentPlayerSlot).toBe(1);
        expect(merged.babble.scores['1']).toBe(12);
        expect(merged.babble.racks['0']).toEqual(ownRack);
        expect(rackLooksRedacted(merged.babble.racks['1'])).toBe(true);
    });

    it('ignores older wire snapshots', () => {
        const local = structuredClone(game);
        local.lastUpdateAt = 5_000;
        local.babble.scores['0'] = 40;

        const older = structuredClone(game);
        older.lastUpdateAt = 4_000;
        older.babble.scores['0'] = 10;

        expect(mergeRemoteGameUpdate(local, older, 0)).toBe(local);
    });

    it('does not regress COMPLETED to a stale ACTIVE refetch', () => {
        const completed = structuredClone(game);
        completed.status = 'COMPLETED';
        completed.lastUpdateAt = 9_000;
        completed.babble.winners = [0];

        const staleActive = structuredClone(game);
        staleActive.status = 'ACTIVE';
        staleActive.lastUpdateAt = 9_500;

        expect(mergeRemoteGameUpdate(completed, staleActive, 0)).toBe(completed);
    });

    it('accepts a COMPLETED wire update over ACTIVE local state', () => {
        const local = structuredClone(game);
        local.status = 'ACTIVE';
        local.lastUpdateAt = 3_000;

        const done = redactGameForSlot(
            {
                ...local,
                status: 'COMPLETED',
                lastUpdateAt: 4_000,
                babble: {
                    ...local.babble,
                    winners: [1],
                    endSummary: {
                        reason: 'went_out',
                        wentOutSlot: 1,
                        timeoutCount: 0,
                        passCount: 0,
                        adjustments: []
                    }
                }
            },
            null
        );

        const merged = mergeRemoteGameUpdate(local, done, 0);
        expect(merged.status).toBe('COMPLETED');
        expect(merged.babble.winners).toEqual([1]);
        expect(merged.babble.endSummary?.reason).toBe('went_out');
    });

    describe('decideStallSync', () => {
        it('stays live when recently synced', () => {
            expect(
                decideStallSync({
                    wsConnected: true,
                    gameStatus: 'ACTIVE',
                    msSinceLastSync: 5_000
                })
            ).toEqual({ markStale: false, shouldResync: false });
        });

        it('marks stale and resyncs after the stall window while Live', () => {
            expect(
                decideStallSync({
                    wsConnected: true,
                    gameStatus: 'ACTIVE',
                    msSinceLastSync: 25_000
                })
            ).toEqual({ markStale: true, shouldResync: true });
        });

        it('does not stall-check when offline or finished', () => {
            expect(
                decideStallSync({
                    wsConnected: false,
                    gameStatus: 'ACTIVE',
                    msSinceLastSync: 60_000
                })
            ).toEqual({ markStale: false, shouldResync: false });
            expect(
                decideStallSync({
                    wsConnected: true,
                    gameStatus: 'COMPLETED',
                    msSinceLastSync: 60_000
                })
            ).toEqual({ markStale: false, shouldResync: false });
        });
    });
});
