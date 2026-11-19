import { describe, expect, it } from 'vitest';
import { createPlayer } from '#lib/server/api-utils.js';
import { ARENAS } from '#lib/game/maps/arenaDefs.js';
import { createInitialState } from './WarfrontStateFactory';

describe('createInitialState spawn placement', () => {
    it('places HQs at manual spawnIndex pads', () => {
        const arenaId = 'dustbowl';
        const def = ARENAS[arenaId];
        const players = [
            createPlayer('Host', 0, false, undefined, 0, 3),
            createPlayer('Bot', 1, true, 'weak', 1, 1)
        ];
        const state = createInitialState('spawn-manual', players, { arenaId, fogOfWar: false });

        expect(state.arena.spawns).toHaveLength(def.spawns.length);

        const hqs = Object.values(state.structures).filter(s => s.type === 'hq');
        expect(hqs).toHaveLength(2);

        const expected = [
            { owner: 0, x: def.spawns[3]!.fx * state.arena.width, y: def.spawns[3]!.fy * state.arena.height },
            { owner: 1, x: def.spawns[1]!.fx * state.arena.width, y: def.spawns[1]!.fy * state.arena.height }
        ];
        for (const exp of expected) {
            const hq = hqs.find(h => h.owner === exp.owner);
            expect(hq).toBeTruthy();
            expect(hq!.x).toBeCloseTo(exp.x, 5);
            expect(hq!.y).toBeCloseTo(exp.y, 5);
        }
    });

    it('falls back to auto assignment when spawnIndex duplicates', () => {
        const players = [
            createPlayer('Host', 0, false, undefined, 0, 0),
            createPlayer('Bot', 1, true, 'weak', 1, 0)
        ];
        const state = createInitialState('spawn-dup', players, { arenaId: 'dustbowl', fogOfWar: false });
        const hqs = Object.values(state.structures).filter(s => s.type === 'hq');
        expect(hqs).toHaveLength(2);
        const positions = hqs.map(h => `${h.x},${h.y}`);
        expect(new Set(positions).size).toBe(2);
    });
});
