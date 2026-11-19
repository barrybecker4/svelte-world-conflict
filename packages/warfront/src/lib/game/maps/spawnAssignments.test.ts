import { describe, expect, it } from 'vitest';
import type { PlayerSlot } from '#lib/game/entities/gameTypes.js';
import { ensureSpawnAssignments, moveOrSwapSpawn, resolveManualSpawns } from './spawnAssignments';

function slot(partial: Partial<PlayerSlot> & { slotIndex: number }): PlayerSlot {
    return { type: 'AI', ...partial };
}

describe('ensureSpawnAssignments', () => {
    it('assigns lowest free pads to slots missing spawnIndex', () => {
        const slots = [slot({ slotIndex: 0 }), slot({ slotIndex: 1 })];
        const next = ensureSpawnAssignments(slots, 6);
        expect(next.map(s => s.spawnIndex)).toEqual([0, 1]);
    });

    it('keeps valid unique assignments and fills gaps', () => {
        const slots = [
            slot({ slotIndex: 0, spawnIndex: 3 }),
            slot({ slotIndex: 1 }),
            slot({ slotIndex: 2, spawnIndex: 3 })
        ];
        const next = ensureSpawnAssignments(slots, 6);
        expect(next[0]!.spawnIndex).toBe(3);
        expect(new Set(next.map(s => s.spawnIndex)).size).toBe(3);
        expect(next.every(s => typeof s.spawnIndex === 'number')).toBe(true);
    });

    it('reassigns out-of-range pads when arena shrinks', () => {
        const slots = [
            slot({ slotIndex: 0, spawnIndex: 0 }),
            slot({ slotIndex: 1, spawnIndex: 5 })
        ];
        const next = ensureSpawnAssignments(slots, 2);
        expect(next[0]!.spawnIndex).toBe(0);
        expect(next[1]!.spawnIndex).toBe(1);
    });
});

describe('moveOrSwapSpawn', () => {
    it('moves to an empty pad', () => {
        const slots = ensureSpawnAssignments(
            [slot({ slotIndex: 0 }), slot({ slotIndex: 1 })],
            4
        );
        const next = moveOrSwapSpawn(slots, 0, 3);
        expect(next.find(s => s.slotIndex === 0)?.spawnIndex).toBe(3);
        expect(next.find(s => s.slotIndex === 1)?.spawnIndex).toBe(1);
        expect(next.some(s => s.spawnIndex === 0)).toBe(false);
    });

    it('swaps with an occupied pad', () => {
        const slots = ensureSpawnAssignments(
            [slot({ slotIndex: 0 }), slot({ slotIndex: 1 })],
            4
        );
        const next = moveOrSwapSpawn(slots, 0, 1);
        expect(next.find(s => s.slotIndex === 0)?.spawnIndex).toBe(1);
        expect(next.find(s => s.slotIndex === 1)?.spawnIndex).toBe(0);
    });

    it('no-ops when fromPad is empty', () => {
        const slots = ensureSpawnAssignments([slot({ slotIndex: 0 })], 4);
        const next = moveOrSwapSpawn(slots, 2, 3);
        expect(next).toEqual(slots);
    });
});

describe('resolveManualSpawns', () => {
    it('returns a map when all assignments are unique and in range', () => {
        const map = resolveManualSpawns(
            [
                { slotIndex: 0, spawnIndex: 2 },
                { slotIndex: 1, spawnIndex: 5 }
            ],
            6
        );
        expect(map?.get(0)).toBe(2);
        expect(map?.get(1)).toBe(5);
    });

    it('returns null on duplicates or OOB', () => {
        expect(
            resolveManualSpawns(
                [
                    { slotIndex: 0, spawnIndex: 1 },
                    { slotIndex: 1, spawnIndex: 1 }
                ],
                4
            )
        ).toBeNull();
        expect(resolveManualSpawns([{ slotIndex: 0, spawnIndex: 9 }], 4)).toBeNull();
        expect(resolveManualSpawns([{ slotIndex: 0 }], 4)).toBeNull();
    });
});
