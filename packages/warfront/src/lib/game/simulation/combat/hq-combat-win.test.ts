import { describe, expect, it } from 'vitest';
import { UNIT_TYPES } from '#lib/game/constants/unitTypes.js';
import { STRUCTURE_TYPES } from '#lib/game/constants/structureTypes.js';
import type { UnitState, WarfrontState } from '#lib/game/entities/gameTypes.js';
import { reduceWarfront } from '#lib/game/actions/reduce.js';
import { makeTestState } from '#lib/game/state/testStateFactory.js';

function makePlayingState(playerCount = 2): WarfrontState {
    const state = makeTestState(playerCount);
    state.phase = 'playing';
    state.countdownTicksRemaining = 0;
    return state;
}

function hqOf(state: WarfrontState, owner: number) {
    return Object.values(state.structures).find(s => s.owner === owner && s.type === 'hq')!;
}

describe('HQ combat destruction', () => {
    it('attack order on enemy HQ eventually destroys it and awards victory', () => {
        const state = makePlayingState(2);
        const enemyHq = hqOf(state, 1);
        const tankDef = UNIT_TYPES.tank;

        // Spawn a pack of tanks in range of the enemy HQ.
        const tanks: UnitState[] = [];
        for (let i = 0; i < 12; i++) {
            const angle = (Math.PI * 2 * i) / 12;
            const dist = STRUCTURE_TYPES.hq.radius + 40;
            const id = `u_test_${i}`;
            const tank: UnitState = {
                id,
                owner: 0,
                type: 'tank',
                x: enemyHq.x + Math.cos(angle) * dist,
                y: enemyHq.y + Math.sin(angle) * dist,
                heading: angle + Math.PI,
                hp: tankDef.maxHp,
                orders: [],
                path: null,
                targetId: null,
                fireCooldown: 0,
                scanCooldown: 0
            };
            state.units[id] = tank;
            tanks.push(tank);
        }

        reduceWarfront(state, {
            type: 'command',
            slotIndex: 0,
            unitIds: tanks.map(t => t.id),
            order: { kind: 'attack', x: enemyHq.x, y: enemyHq.y, targetId: enemyHq.id },
            queue: false
        });

        // 3000 HP / (12 tanks * 14 dmg / 1.1s) ≈ 20s ≈ 200 ticks; allow margin.
        for (let i = 0; i < 400; i++) {
            reduceWarfront(state, { type: 'tickFrame' });
            if (state.phase === 'finished') break;
        }

        expect(state.structures[enemyHq.id]).toBeUndefined();
        expect(state.players[1]!.eliminated).toBe(true);
        expect(state.phase).toBe('finished');
        expect(state.winnerId).toBe(0);
        expect(state.explosions.some(e => e.size === 'large')).toBe(true);
    });
});
