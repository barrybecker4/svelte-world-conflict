import { describe, expect, it } from 'vitest';
import type { GameRecord, TheaterRollBatch } from '@dnd/game-core/types';
import {
    batchesForPlayerThread,
    mergeRollBatch,
    syncBatchesFromGame,
    visibleEntryCountForBatch
} from './theaterState';

function stubGame(rollTheater?: GameRecord['dnd']['rollTheater']): GameRecord {
    return {
        gameId: 'g1',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 4,
        players: [{ slotIndex: 0, name: 'Host', color: '#f00' }],
        dnd: {
            scenarioId: 'test',
            sheets: {},
            log: { compressedSummary: '', recentEvents: [] },
            chatTail: [],
            rollTheater
        },
        createdAt: 0
    };
}

describe('theaterState', () => {
    it('filters batches by player thread', () => {
        const game = stubGame({
            batches: [
                { t: 1, threadId: 'main', entries: [] },
                { t: 2, threadId: 'east', entries: [] }
            ]
        });
        expect(batchesForPlayerThread(game, 0)).toHaveLength(1);
        expect(batchesForPlayerThread(game, 0)[0]?.threadId).toBe('main');
    });

    it('mergeRollBatch dedupes by timestamp', () => {
        const a: TheaterRollBatch = { t: 1, threadId: 'main', entries: [] };
        const b: TheaterRollBatch = { t: 1, threadId: 'main', entries: [{ id: 'r1', label: 'x', kind: 'attack', modifier: 0, total: 10, actorName: 'Z' }] };
        const merged = mergeRollBatch([a], b);
        expect(merged).toHaveLength(1);
        expect(merged[0]?.entries).toHaveLength(1);
    });

    it('syncBatchesFromGame merges server history', () => {
        const local: TheaterRollBatch[] = [{ t: 1, threadId: 'main', entries: [] }];
        const game = stubGame({
            batches: [
                { t: 1, threadId: 'main', entries: [] },
                { t: 2, threadId: 'main', entries: [] }
            ]
        });
        const synced = syncBatchesFromGame(local, game, 0);
        expect(synced).toHaveLength(2);
    });

    it('visibleEntryCountForBatch respects stagger', () => {
        const batch: TheaterRollBatch = {
            t: 1,
            threadId: 'main',
            entries: [
                { id: 'a', label: 'a', kind: 'attack', modifier: 0, total: 1, actorName: 'A' },
                { id: 'b', label: 'b', kind: 'attack', modifier: 0, total: 2, actorName: 'B' }
            ]
        };
        expect(visibleEntryCountForBatch(batch, 1, true)).toBe(1);
        expect(visibleEntryCountForBatch(batch, 2, true)).toBe(2);
        expect(visibleEntryCountForBatch(batch, 0, false)).toBe(2);
    });
});
