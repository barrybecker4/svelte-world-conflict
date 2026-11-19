import { describe, it, expect } from 'vitest';
import { TANK_BATTLE_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { Player } from '#lib/game/entities/gameTypes.js';
import { MAP_DEFINITIONS } from '#lib/game/maps/index.js';
import { tankOverlapsWall } from '#lib/game/simulation/collisions.js';
import { createInitialState } from './TankBattleStateFactory';

function makePlayers(count: number): Player[] {
    return Array.from({ length: count }, (_, slotIndex) => ({
        slotIndex,
        name: `Player ${slotIndex + 1}`,
        color: '#ff0000',
        isAI: false
    }));
}

describe('createInitialState', () => {
    it('places tanks clear of walls on every map', () => {
        for (const map of MAP_DEFINITIONS) {
            const state = createInitialState('tb-test', map.id, makePlayers(TANK_BATTLE_CONSTANTS.MAX_PLAYERS));

            for (const tank of Object.values(state.tanks)) {
                const overlapping = state.walls.some(wall => tankOverlapsWall(tank, wall));
                expect(overlapping, `${map.id} slot ${tank.slotIndex}`).toBe(false);
            }
        }
    });

    it('uses slot index for spawn selection', () => {
        const players: Player[] = [
            { slotIndex: 0, name: 'A', color: '#f00', isAI: false },
            { slotIndex: 2, name: 'B', color: '#0f0', isAI: false }
        ];
        const state = createInitialState('tb-test', 'arena-classic', players);
        const map = MAP_DEFINITIONS.find(m => m.id === 'arena-classic')!;

        expect(state.tanks[0]?.angle).toBe(map.spawns[0]!.angle);
        expect(state.tanks[2]?.angle).toBe(map.spawns[2]!.angle);
        expect(state.tanks[1]).toBeUndefined();
    });
});
