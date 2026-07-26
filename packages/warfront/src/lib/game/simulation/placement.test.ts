import { describe, expect, it } from 'vitest';
import { applyPlaceStructure } from '$lib/game/actions/commands';
import { STRUCTURE_TYPES } from '$lib/game/constants/structureTypes';
import type { StructureState, UnitState, WarfrontState } from '$lib/game/entities/gameTypes';
import { MINE_SNAP_DIST, validatePlacement } from '$lib/game/simulation/placement';
import { makeTestState } from '$lib/game/state/testStateFactory';

function addEngineer(state: WarfrontState, owner: number, x: number, y: number): UnitState {
    const unit: UnitState = {
        id: `u_eng_${state.nextEntityId++}`,
        owner,
        type: 'engineer',
        x,
        y,
        heading: 0,
        hp: 60,
        path: null,
        orders: [],
        targetId: null,
        fireCooldown: 0,
        scanCooldown: 0
    };
    state.units[unit.id] = unit;
    return unit;
}

describe('validatePlacement', () => {
    it('rejects out-of-bounds placement', () => {
        const state = makeTestState(1);
        const result = validatePlacement(state, 'powerPlant', -10, -10);
        expect(result.ok).toBe(false);
        expect(result.reason).toBe('Out of bounds');
    });

    it('snaps extractors onto free mines', () => {
        const state = makeTestState(1);
        const mine = state.arena.mines[0];
        if (!mine) return;
        const result = validatePlacement(state, 'extractor', mine.x + 10, mine.y + 10);
        expect(result.ok).toBe(true);
        expect(result.mine?.id).toBe(mine.id);
        expect(result.x).toBe(mine.x);
        expect(result.y).toBe(mine.y);
    });

    it('rejects extractors on occupied mines', () => {
        const state = makeTestState(1);
        const mine = state.arena.mines[0];
        if (!mine) return;
        mine.extractorId = 's_existing';
        const result = validatePlacement(state, 'extractor', mine.x, mine.y);
        expect(result.ok).toBe(false);
        expect(result.reason).toBe('Deposit occupied');
    });

    it('snaps extractors when the click is on the mine crystal rim', () => {
        const state = makeTestState(1);
        const mine = state.arena.mines[0]!;
        // drawMine glow hex uses radius 13 * ART_SCALE (4) = 52 world units.
        const visualRadius = 52;
        expect(MINE_SNAP_DIST).toBeGreaterThanOrEqual(visualRadius);

        const result = validatePlacement(state, 'extractor', mine.x + visualRadius - 1, mine.y);
        expect(result.ok).toBe(true);
        expect(result.mine?.id).toBe(mine.id);
        expect(result.x).toBe(mine.x);
        expect(result.y).toBe(mine.y);
    });
});

describe('applyPlaceStructure', () => {
    it('places a blueprint and orders the builder', () => {
        const state = makeTestState(1);
        state.phase = 'playing';
        const hq = Object.values(state.structures).find(s => s.type === 'hq')!;
        const engineer = addEngineer(state, 0, hq.x + 40, hq.y);

        // Find a clear spot away from HQ and mines.
        let placed: StructureState | null = null;
        for (let attempt = 0; attempt < 80 && !placed; attempt++) {
            const angle = (attempt / 80) * Math.PI * 2;
            const dist = 180 + (attempt % 10) * 40;
            const x = hq.x + Math.cos(angle) * dist;
            const y = hq.y + Math.sin(angle) * dist;
            if (!validatePlacement(state, 'powerPlant', x, y).ok) continue;
            placed = applyPlaceStructure(state, 0, 'powerPlant', x, y, [engineer.id], false);
        }

        expect(placed).not.toBeNull();
        expect(placed!.buildProgress).toBe(0);
        expect(placed!.hp).toBe(Math.max(1, STRUCTURE_TYPES.powerPlant.maxHp * 0.1));
        expect(engineer.orders[0]?.kind).toBe('build');
        expect(engineer.orders[0]?.targetId).toBe(placed!.id);
    });

    it('rejects structures that require unmet research', () => {
        const state = makeTestState(1);
        state.phase = 'playing';
        const hq = Object.values(state.structures).find(s => s.type === 'hq')!;
        const engineer = addEngineer(state, 0, hq.x + 40, hq.y);
        const result = applyPlaceStructure(state, 0, 'heavyTower', hq.x + 250, hq.y + 250, [engineer.id], false);
        expect(result).toBeNull();
    });
});
