import { describe, expect, it } from 'vitest';
import { WARFRONT_CONSTANTS } from '$lib/game/constants/gameConstants';
import { UNIT_TYPES } from '$lib/game/constants/unitTypes';
import type { UnitState, WarfrontState } from '$lib/game/entities/gameTypes';
import { cellCenterX, cellCenterY, hasWorldClearance } from '$lib/game/maps/grid';
import { normalizeArenaWalkable, syncWalkablePacked } from '$lib/game/maps/normalizeArena';
import { setUnitDestination, stepIdleSeparation, stepUnitMovement } from '$lib/game/simulation/units/movement';
import { SpatialHash } from '$lib/game/simulation/spatialHash';
import { makeTestState } from '$lib/game/state/testStateFactory';

const CELL = WARFRONT_CONSTANTS.CELL_SIZE;

function addUnit(
    state: WarfrontState,
    partial: Partial<UnitState> & Pick<UnitState, 'owner' | 'type' | 'x' | 'y'>
): UnitState {
    const unit: UnitState = {
        id: `u_${state.nextEntityId++}`,
        heading: 0,
        hp: UNIT_TYPES[partial.type].maxHp,
        path: null,
        orders: [],
        targetId: null,
        fireCooldown: 0,
        scanCooldown: 0,
        holdFire: false,
        ...partial
    };
    state.units[unit.id] = unit;
    return unit;
}

function block(state: WarfrontState, col: number, row: number): void {
    const grid = normalizeArenaWalkable(state.arena);
    grid[row * state.arena.cols + col] = 0;
    syncWalkablePacked(state.arena);
}

/** Paint an L-shaped wall with the concave corner open at (openCol, openRow). */
function paintLWall(state: WarfrontState, openCol: number, openRow: number): void {
    for (let row = openRow - 4; row <= openRow + 1; row++) block(state, openCol + 1, row);
    for (let col = openCol - 4; col <= openCol + 1; col++) block(state, col, openRow + 1);
}

describe('movement', () => {
    it('advances along a path toward the destination', () => {
        const state = makeTestState(1);
        state.phase = 'playing';
        const unit = addUnit(state, { owner: 0, type: 'tank', x: 200, y: 200 });
        setUnitDestination(state, unit, 400, 200);
        expect(unit.path).not.toBeNull();
        expect(unit.path!.length).toBeGreaterThan(0);

        const hash = new SpatialHash(64);
        hash.insert(unit);
        const xBefore = unit.x;
        for (let i = 0; i < 5; i++) {
            stepUnitMovement(state, unit, hash, 0.1);
        }
        expect(unit.x).toBeGreaterThan(xBefore);
    });

    it('nudges overlapping idle units apart', () => {
        const state = makeTestState(1);
        state.phase = 'playing';
        const a = addUnit(state, { owner: 0, type: 'tank', x: 300, y: 300 });
        const b = addUnit(state, { owner: 0, type: 'tank', x: 300, y: 300 });
        const hash = new SpatialHash(64);
        hash.insert(a);
        hash.insert(b);

        stepIdleSeparation(state, a, hash, 0.1);
        stepIdleSeparation(state, b, hash, 0.1);

        expect(a.x !== 300 || a.y !== 300 || b.x !== 300 || b.y !== 300).toBe(true);
    });

    it('ejects idle units pressed into an L-corner obstacle', () => {
        const state = makeTestState(1);
        state.phase = 'playing';
        const openCol = 12;
        const openRow = 12;
        paintLWall(state, openCol, openRow);

        const wallLeft = (openCol + 1) * CELL;
        const wallTop = (openRow + 1) * CELL;
        const unit = addUnit(state, {
            owner: 0,
            type: 'tank',
            x: wallLeft - 3,
            y: wallTop - 3
        });
        expect(hasWorldClearance(state.arena, unit.x, unit.y, UNIT_TYPES.tank.radius, false)).toBe(
            false
        );

        const hash = new SpatialHash(64);
        hash.insert(unit);
        stepIdleSeparation(state, unit, hash, 0.1);

        expect(hasWorldClearance(state.arena, unit.x, unit.y, UNIT_TYPES.tank.radius, false)).toBe(
            true
        );
    });

    it('does not steer a moving unit into obstacle overlap via separation', () => {
        const state = makeTestState(1);
        state.phase = 'playing';
        const openCol = 14;
        const openRow = 10;
        paintLWall(state, openCol, openRow);

        // Park just clear of the corner, with a packed neighbor pushing into the wall.
        const clearX = cellCenterX(openCol);
        const clearY = cellCenterY(openRow);
        const unit = addUnit(state, { owner: 0, type: 'tank', x: clearX, y: clearY });
        unit.path = [{ x: clearX + 80, y: clearY }];
        const pusher = addUnit(state, {
            owner: 0,
            type: 'tank',
            x: clearX - 8,
            y: clearY - 8
        });

        const hash = new SpatialHash(64);
        hash.insert(unit);
        hash.insert(pusher);

        for (let i = 0; i < 20; i++) {
            stepUnitMovement(state, unit, hash, 0.05);
            expect(
                hasWorldClearance(state.arena, unit.x, unit.y, UNIT_TYPES.tank.radius, false)
            ).toBe(true);
        }
    });
});
