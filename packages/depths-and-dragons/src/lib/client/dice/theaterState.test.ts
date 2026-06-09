import { describe, expect, it } from 'vitest';
import type { GameRecord, TheaterRollBatch } from '@dnd/game-core/types';
import {
    batchesForPlayerThread,
    isPlayerTheaterEntry,
    mergeRollBatch,
    partitionTheaterEntries,
    roundNumberForBatch,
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
        const b: TheaterRollBatch = {
            t: 1,
            threadId: 'main',
            entries: [{ id: 'r1', label: 'x', kind: 'attack', modifier: 0, total: 10, actorName: 'Z' }]
        };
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

    it('syncBatchesFromGame keeps local batches when server has none yet', () => {
        const local: TheaterRollBatch[] = [
            {
                t: 99,
                threadId: 'main',
                entries: [
                    {
                        id: 'r1',
                        label: 'Attack',
                        kind: 'attack',
                        modifier: 0,
                        total: 15,
                        actorName: 'Barry'
                    }
                ]
            }
        ];
        const synced = syncBatchesFromGame(local, stubGame(), 0);
        expect(synced).toEqual(local);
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

    it('isPlayerTheaterEntry detects PC vs enemy rolls', () => {
        const sheets = {
            '0': {
                id: '0',
                ownerSlot: 0,
                name: 'Briana',
                class: 'Fighter',
                race: 'Human',
                gender: 'Female',
                level: 1,
                hp: { current: 10, max: 10 },
                ac: 16,
                abilities: { STR: 16, DEX: 10, CON: 14, INT: 8, WIS: 12, CHA: 10 },
                savingThrows: [],
                skills: [],
                inventory: [],
                spells: [],
                spellSlots: { byLevel: {} },
                languages: ['Common'],
                features: [],
                conditions: [],
                xp: 0,
                gold: 0,
                notes: ''
            }
        };
        const pcAttack = {
            id: 'r1',
            label: 'Briana attack',
            kind: 'attack' as const,
            modifier: 3,
            total: 18,
            actorSheetId: '0',
            actorName: 'Briana'
        };
        const enemyAttack = {
            id: 'r2',
            label: 'Zombie claw',
            kind: 'attack' as const,
            modifier: 3,
            total: 17,
            actorName: 'Zombie claw'
        };
        expect(isPlayerTheaterEntry(pcAttack, sheets)).toBe(true);
        expect(isPlayerTheaterEntry(enemyAttack, sheets)).toBe(false);
    });

    it('partitionTheaterEntries splits mixed batches', () => {
        const sheets = {
            '0': {
                id: '0',
                ownerSlot: 0,
                name: 'Briana',
                class: 'Fighter',
                race: 'Human',
                gender: 'Female',
                level: 1,
                hp: { current: 10, max: 10 },
                ac: 16,
                abilities: { STR: 16, DEX: 10, CON: 14, INT: 8, WIS: 12, CHA: 10 },
                savingThrows: [],
                skills: [],
                inventory: [],
                spells: [],
                spellSlots: { byLevel: {} },
                languages: ['Common'],
                features: [],
                conditions: [],
                xp: 0,
                gold: 0,
                notes: ''
            }
        };
        const entries = [
            {
                id: 'pc-atk',
                label: 'Briana attack',
                kind: 'attack' as const,
                modifier: 3,
                total: 18,
                actorSheetId: '0',
                actorName: 'Briana'
            },
            {
                id: 'en-atk',
                label: 'Zombie claw',
                kind: 'attack' as const,
                modifier: 3,
                total: 17,
                actorName: 'Zombie claw'
            },
            {
                id: 'en-dmg',
                label: 'Zombie claw damage',
                kind: 'damage' as const,
                modifier: 0,
                total: 5,
                actorName: 'Zombie claw',
                targetSheetId: '0',
                targetName: 'Briana'
            },
            {
                id: 'pc-dmg',
                label: 'Briana damage',
                kind: 'damage' as const,
                modifier: 0,
                total: 8,
                actorSheetId: '0',
                actorName: 'Briana'
            }
        ];
        const { player, opponent } = partitionTheaterEntries(entries, sheets);
        expect(player.map(e => e.id)).toEqual(['pc-atk', 'pc-dmg']);
        expect(opponent.map(e => e.id)).toEqual(['en-atk', 'en-dmg']);
    });

    it('roundNumberForBatch prefers batch.round', () => {
        const batches = [
            { t: 1, threadId: 'main', round: 1, entries: [] },
            { t: 2, threadId: 'main', round: 5, entries: [] }
        ];
        expect(roundNumberForBatch(batches, batches[1] ?? null)).toBe(5);
    });

    it('roundNumberForBatch prefers batch.round over live game round counter', () => {
        const game = stubGame({
            batches: [{ t: 1, threadId: 'main', round: 3, entries: [] }],
            roundByThread: { main: 5 }
        });
        const batch = game.dnd.rollTheater!.batches[0]!;
        expect(roundNumberForBatch([], batch, game, 0)).toBe(3);
    });
});
