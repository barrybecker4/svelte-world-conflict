import { describe, expect, it } from 'vitest';
import { applyPlaceStructure, resolveBuilders } from '#lib/game/actions/placeStructure.js';
import { reduceWarfront } from '#lib/game/actions/reduce.js';
import { simulateTick } from '#lib/game/simulation/tick.js';
import { makeTestState } from '#lib/game/state/testStateFactory.js';

describe('resolveBuilders / place without selection', () => {
    it('auto-assigns nearest idle engineer when builderIds is empty', () => {
        const state = makeTestState(1);
        state.phase = 'playing';
        const eng = Object.values(state.units).find(u => u.type === 'engineer')!;
        const mine = state.arena.mines[0]!;

        const builders = resolveBuilders(state, 0, [], mine.x, mine.y);
        expect(builders.map(b => b.id)).toEqual([eng.id]);

        const structure = applyPlaceStructure(state, 0, 'extractor', mine.x, mine.y, [], false);
        expect(structure).not.toBeNull();
        expect(eng.orders[0]).toMatchObject({ kind: 'build', targetId: structure!.id });
        expect(eng.path).not.toBeNull();
    });

    it('assigns different idle engineers across chained placements', () => {
        const state = makeTestState(1);
        state.phase = 'playing';
        const hq = Object.values(state.structures).find(s => s.type === 'hq')!;
        while (Object.values(state.units).filter(u => u.type === 'engineer').length < 3) {
            const id = `u_eng_${state.nextEntityId++}`;
            state.units[id] = {
                id,
                owner: 0,
                type: 'engineer',
                x: hq.x + 40,
                y: hq.y + 20 * Object.keys(state.units).length,
                heading: 0,
                hp: 60,
                path: null,
                orders: [],
                targetId: null,
                fireCooldown: 0,
                scanCooldown: 0,
                holdFire: false
            };
        }

        const freeMines = state.arena.mines.filter(m => !m.extractorId).slice(0, 3);
        expect(freeMines.length).toBe(3);

        const assigned = new Set<string>();
        for (const mine of freeMines) {
            reduceWarfront(state, {
                type: 'placeStructure',
                slotIndex: 0,
                structureType: 'extractor',
                x: mine.x,
                y: mine.y,
                builderIds: [],
                queue: false
            });
            const eng = Object.values(state.units).find(
                u => u.type === 'engineer' && u.orders[0]?.kind === 'build' && !assigned.has(u.id)
            );
            expect(eng).toBeTruthy();
            assigned.add(eng!.id);
        }
        expect(assigned.size).toBe(3);

        for (let i = 0; i < 40; i++) simulateTick(state);
        const progressing = Object.values(state.structures).filter(
            s => s.type === 'extractor' && s.buildProgress > 0
        );
        expect(progressing.length).toBeGreaterThan(0);
    });
});
