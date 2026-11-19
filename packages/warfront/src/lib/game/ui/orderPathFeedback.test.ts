import { describe, expect, it } from 'vitest';
import { applyCommand } from '#lib/game/actions/commanderOrders.js';
import { WARFRONT_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { UNIT_TYPES } from '#lib/game/constants/unitTypes.js';
import type { ArenaState, UnitState, WarfrontState } from '#lib/game/entities/gameTypes.js';
import { isCellLand, isWorldWater, worldToCol, worldToRow } from '#lib/game/maps/grid.js';
import { findPath } from '#lib/game/simulation/map/pathfinding.js';
import { computeVision, isPointVisible } from '#lib/game/simulation/map/vision.js';
import { makeTestState } from '#lib/game/state/testStateFactory.js';
import { committedOrderPaths, previewOrderPath } from '#lib/game/ui/orderPathFeedback.js';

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

/** Outward of a Rivergate spawn so the point stays in that wedge, off the HQ footprint. */
function wedgePoint(arena: ArenaState, index: number): { x: number; y: number } {
    const spawn = arena.spawns[index]!;
    const dx = spawn.x - arena.width / 2;
    const dy = spawn.y - arena.height / 2;
    const len = Math.hypot(dx, dy) || 1;
    return { x: spawn.x + (dx / len) * 100, y: spawn.y + (dy / len) * 100 };
}

function distPointToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    if (len2 === 0) return Math.hypot(px - ax, py - ay);
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function nearestBridgeDistance(
    points: Array<{ x: number; y: number }>,
    spans: Array<{ x: number; y: number }>
): number {
    let best = Infinity;
    for (const span of spans) {
        for (let i = 0; i < points.length; i++) {
            const point = points[i]!;
            best = Math.min(best, Math.hypot(point.x - span.x, point.y - span.y));
            if (i === 0) continue;
            const prev = points[i - 1]!;
            best = Math.min(best, distPointToSegment(span.x, span.y, prev.x, prev.y, point.x, point.y));
        }
    }
    return best;
}

function polylineStepsOnWater(arena: ArenaState, points: Array<{ x: number; y: number }>): boolean {
    for (let i = 0; i < points.length; i++) {
        const point = points[i]!;
        if (isWorldWater(arena, point.x, point.y)) return true;
        if (i === 0) continue;
        const prev = points[i - 1]!;
        const span = Math.hypot(point.x - prev.x, point.y - prev.y);
        const steps = Math.max(1, Math.ceil(span / (CELL / 2)));
        for (let s = 1; s < steps; s++) {
            const t = s / steps;
            if (isWorldWater(arena, prev.x + (point.x - prev.x) * t, prev.y + (point.y - prev.y) * t)) {
                return true;
            }
        }
    }
    return false;
}

describe('order path feedback on Rivergate', () => {
    const state = makeTestState(2, { arenaId: 'rivergate' });
    const from = wedgePoint(state.arena, 0);
    const to = wedgePoint(state.arena, 3);

    it('routes a tank preview across a bridge and off open water', () => {
        expect(isCellLand(state.arena, worldToCol(from.x), worldToRow(from.y))).toBe(true);
        expect(isCellLand(state.arena, worldToCol(to.x), worldToRow(to.y))).toBe(true);
        const tank = addUnit(state, { owner: 0, type: 'tank', x: from.x, y: from.y });
        const preview = previewOrderPath(state, [tank.id], to.x, to.y, 0);
        expect(preview).not.toBeNull();
        const spans = state.arena.bridgeSpans ?? [];
        expect(spans.length).toBeGreaterThan(0);
        const limit = Math.max(...spans.map(span => Math.hypot(span.length, span.width) / 2));
        expect(nearestBridgeDistance(preview!.points, spans)).toBeLessThanOrEqual(limit + 1);
        expect(polylineStepsOnWater(state.arena, preview!.points)).toBe(false);
    });

    it('lets an engineer preview enter water', () => {
        const engineer = addUnit(state, { owner: 0, type: 'engineer', x: from.x, y: from.y });
        const preview = previewOrderPath(state, [engineer.id], to.x, to.y, 0);
        expect(preview).not.toBeNull();
        expect(polylineStepsOnWater(state.arena, preview!.points)).toBe(true);
    });

    it('follows the tank route for a mixed engineer and tank selection', () => {
        const engineer = addUnit(state, { owner: 0, type: 'engineer', x: from.x, y: from.y });
        const tank = addUnit(state, { owner: 0, type: 'tank', x: from.x, y: from.y });
        const tankPreview = previewOrderPath(state, [tank.id], to.x, to.y, 0);
        const mixed = previewOrderPath(state, [engineer.id, tank.id], to.x, to.y, 0);
        expect(tankPreview).not.toBeNull();
        expect(mixed).not.toBeNull();
        expect(mixed!.points).toEqual(tankPreview!.points);
        expect(polylineStepsOnWater(state.arena, mixed!.points)).toBe(false);
    });

    it('includes the destination on committed lines when that cell is outside vision', () => {
        const tank = addUnit(state, { owner: 0, type: 'tank', x: from.x, y: from.y });
        const path = findPath(
            state.arena,
            from.x,
            from.y,
            to.x,
            to.y,
            false,
            Math.max(6000, state.arena.cols * state.arena.rows),
            UNIT_TYPES.tank.radius
        );
        expect(path).not.toBeNull();
        tank.orders = [{ kind: 'move', x: to.x, y: to.y }];
        tank.path = path;
        const vision = computeVision(state, 0);
        expect(isPointVisible(vision, to.x, to.y)).toBe(false);

        const moving = committedOrderPaths(state, [tank.id], 0);
        expect(moving).toHaveLength(1);
        expect(moving[0]!.kind).toBe('move');
        expect(moving[0]!.destination).toEqual({ x: to.x, y: to.y });
        expect(moving[0]!.points.some(point => Math.hypot(point.x - to.x, point.y - to.y) < CELL)).toBe(true);

        tank.path = null;
        const stopped = committedOrderPaths(state, [tank.id], 0);
        expect(stopped[0]!.destination).toEqual({ x: to.x, y: to.y });
        expect(stopped[0]!.points.length).toBeLessThan(2);
        expect(polylineStepsOnWater(state.arena, stopped[0]!.points)).toBe(false);
    });

    it('produces a committed fording polyline for an engineer move order', () => {
        state.phase = 'playing';
        const engineer = addUnit(state, { owner: 0, type: 'engineer', x: from.x, y: from.y });
        applyCommand(state, 0, [engineer.id], { kind: 'move', x: to.x, y: to.y }, false);
        expect(engineer.orders[0]?.kind).toBe('move');

        const lines = committedOrderPaths(state, [engineer.id], 0);
        expect(lines).toHaveLength(1);
        expect(lines[0]!.kind).toBe('move');
        expect(lines[0]!.points.length).toBeGreaterThanOrEqual(2);
        expect(polylineStepsOnWater(state.arena, lines[0]!.points)).toBe(true);
        expect(Math.hypot(lines[0]!.destination.x - to.x, lines[0]!.destination.y - to.y)).toBeLessThan(CELL);
    });
});
