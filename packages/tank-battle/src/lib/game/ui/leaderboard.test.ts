import { describe, expect, it } from 'vitest';
import type { Player, TankState } from '$lib/game/entities/gameTypes';
import { countAliveTanks, sortPlayersByHealth, tankHealthPercent } from './leaderboard';

function tank(overrides: Partial<TankState> & Pick<TankState, 'slotIndex'>): TankState {
    return {
        x: 0,
        y: 0,
        angle: 0,
        vx: 0,
        vy: 0,
        health: 100,
        maxHealth: 100,
        alive: true,
        input: {
            rotateLeft: false,
            rotateRight: false,
            thrustForward: false,
            thrustReverse: false,
            fire: false
        },
        hasActiveBullet: false,
        fireCooldownRemaining: 0,
        firePressed: false,
        ...overrides
    };
}

function player(slotIndex: number, name: string): Player {
    return { slotIndex, name, color: '#fff', isAI: false };
}

function tanksRecord(entries: Array<[number, Partial<TankState> & Pick<TankState, 'slotIndex'>]>): Record<number, TankState> {
    const record: Record<number, TankState> = {};
    for (const [index, overrides] of entries) {
        record[index] = tank(overrides);
    }
    return record;
}

describe('leaderboard', () => {
    it('sorts by health descending with slot index tie-break', () => {
        const players = [player(0, 'A'), player(1, 'B'), player(2, 'C')];
        const tanks = tanksRecord([
            [0, { slotIndex: 0, health: 50 }],
            [1, { slotIndex: 1, health: 80 }],
            [2, { slotIndex: 2, health: 80 }]
        ]);

        const sorted = sortPlayersByHealth(players, tanks);
        expect(sorted.map(p => p.slotIndex)).toEqual([1, 2, 0]);
    });

    it('treats eliminated tanks as zero health', () => {
        const players = [player(0, 'A'), player(1, 'B')];
        const tanks = tanksRecord([
            [0, { slotIndex: 0, health: 10, alive: false }],
            [1, { slotIndex: 1, health: 20 }]
        ]);

        const sorted = sortPlayersByHealth(players, tanks);
        expect(sorted[0]!.slotIndex).toBe(1);
    });

    it('counts alive tanks', () => {
        const players = [player(0, 'A'), player(1, 'B')];
        const tanks = tanksRecord([
            [0, { slotIndex: 0, alive: true }],
            [1, { slotIndex: 1, alive: false }]
        ]);
        expect(countAliveTanks(players, tanks)).toBe(1);
    });

    it('returns zero percent for eliminated tanks', () => {
        expect(tankHealthPercent(tank({ slotIndex: 0, health: 50, alive: false }))).toBe(0);
        expect(tankHealthPercent(tank({ slotIndex: 0, health: 50, maxHealth: 100 }))).toBe(50);
    });
});
