import { describe, expect, it } from 'vitest';
import { applyCommand } from '#lib/game/actions/commanderOrders.js';
import { applyPlaceStructure } from '#lib/game/actions/placeStructure.js';
import { WARFRONT_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { UNIT_TYPES } from '#lib/game/constants/unitTypes.js';
import type { UnitState, WarfrontState } from '#lib/game/entities/gameTypes.js';
import { cellIndex, findNearestPassable, worldToCol, worldToRow } from '#lib/game/maps/grid.js';
import { normalizeArenaWalkable, syncWalkablePacked } from '#lib/game/maps/normalizeArena.js';
import { validatePlacement } from '#lib/game/simulation/map/placement.js';
import { SpatialHash } from '#lib/game/simulation/spatialHash.js';
import { simulateTick } from '#lib/game/simulation/tick.js';
import { engageOrChase } from '#lib/game/simulation/units/units.js';
import { makeTestState } from '#lib/game/state/testStateFactory.js';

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

function angleDelta(a: number, b: number): number {
    let d = a - b;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return Math.abs(d);
}

describe('engageOrChase', () => {
    it('fires when the target is in range', () => {
        const state = makeTestState(2);
        const shooter = addUnit(state, { owner: 0, type: 'tank', x: 100, y: 100 });
        const target = addUnit(state, { owner: 1, type: 'scout', x: 120, y: 100 });
        shooter.targetId = target.id;
        const hpBefore = target.hp;
        const hash = new SpatialHash(64);
        hash.insert(shooter);
        hash.insert(target);

        const acted = engageOrChase(state, shooter, hash, 0.1, UNIT_TYPES.tank.weaponRange, true);

        expect(acted).toBe(true);
        expect(target.hp).toBeLessThan(hpBefore);
        expect(shooter.fireCooldown).toBeGreaterThan(0);
    });

    it('clears target without chasing when chaseOutOfRange is false', () => {
        const state = makeTestState(2);
        const shooter = addUnit(state, { owner: 0, type: 'tank', x: 100, y: 100 });
        const target = addUnit(state, { owner: 1, type: 'scout', x: 500, y: 100 });
        shooter.targetId = target.id;
        const hash = new SpatialHash(64);
        hash.insert(shooter);
        hash.insert(target);

        const acted = engageOrChase(state, shooter, hash, 0.1, UNIT_TYPES.tank.weaponRange, false);

        expect(acted).toBe(false);
        expect(shooter.targetId).toBeNull();
        expect(target.hp).toBe(UNIT_TYPES.scout.maxHp);
    });
});

describe('engineer build approach', () => {
    it('does not thrash heading while clustered at a stalled build site', () => {
        const state = makeTestState(1);
        state.phase = 'playing';
        // Stall construction so engineers linger on-site.
        state.economies[0]!.mass = 0;
        state.economies[0]!.energy = 0;
        state.economies[0]!.massIncome = 0;
        state.economies[0]!.energyIncome = 0;

        const hq = Object.values(state.structures).find(s => s.type === 'hq')!;
        let siteX = 0;
        let siteY = 0;
        let found = false;
        for (let attempt = 0; attempt < 80 && !found; attempt++) {
            const angle = (attempt / 80) * Math.PI * 2;
            const dist = 180 + (attempt % 10) * 40;
            const x = hq.x + Math.cos(angle) * dist;
            const y = hq.y + Math.sin(angle) * dist;
            if (!validatePlacement(state, 'powerPlant', x, y).ok) continue;
            siteX = x;
            siteY = y;
            found = true;
        }
        expect(found).toBe(true);

        const engineers = [0, 1, 2, 3, 4].map(i =>
            addUnit(state, {
                owner: 0,
                type: 'engineer',
                x: siteX - 40 + (i % 3) * 12,
                y: siteY + 50 + Math.floor(i / 3) * 12
            })
        );

        const structure = applyPlaceStructure(
            state,
            0,
            'powerPlant',
            siteX,
            siteY,
            engineers.map(e => e.id),
            false
        );
        expect(structure).not.toBeNull();

        let maxOnSiteSwing = 0;
        let maxNearSwing = 0;
        let buildingTicks = 0;
        const prev = engineers.map(e => e.heading);
        const onSite = engineers.map(() => false);
        // powerPlant radius 20 + engineer 9 + pad 14 + arrival 20 + cell 32 = 95; near band ~140.
        const nearBand = 140;

        for (let i = 0; i < 200; i++) {
            simulateTick(state);
            for (let idx = 0; idx < engineers.length; idx++) {
                const e = engineers[idx]!;
                const swing = angleDelta(e.heading, prev[idx]!);
                const d = Math.hypot(e.x - structure!.x, e.y - structure!.y);
                const building = e.path === null && e.orders[0]?.kind === 'build';
                if (building) {
                    buildingTicks++;
                    if (onSite[idx]) maxOnSiteSwing = Math.max(maxOnSiteSwing, swing);
                    onSite[idx] = true;
                } else if (d <= nearBand) {
                    maxNearSwing = Math.max(maxNearSwing, swing);
                }
                prev[idx] = e.heading;
            }
        }

        expect(buildingTicks).toBeGreaterThan(100);
        expect(onSite.some(Boolean)).toBe(true);
        // Separation used to spin builders ~2+ rad/tick ("cha-cha") near the site.
        expect(maxOnSiteSwing).toBeLessThan(0.35);
        expect(maxNearSwing).toBeLessThan(0.35);
    });

    it('assigns a path immediately when placing a distant blueprint', () => {
        const state = makeTestState(1);
        state.phase = 'playing';
        const hq = Object.values(state.structures).find(s => s.type === 'hq')!;
        let siteX = 0;
        let siteY = 0;
        let found = false;
        for (let attempt = 0; attempt < 80 && !found; attempt++) {
            const angle = (attempt / 80) * Math.PI * 2;
            const d = 200 + (attempt % 10) * 30;
            const x = hq.x + Math.cos(angle) * d;
            const y = hq.y + Math.sin(angle) * d;
            if (!validatePlacement(state, 'powerPlant', x, y).ok) continue;
            siteX = x;
            siteY = y;
            found = true;
        }
        expect(found).toBe(true);

        const eng = addUnit(state, { owner: 0, type: 'engineer', x: hq.x + 50, y: hq.y });
        const structure = applyPlaceStructure(state, 0, 'powerPlant', siteX, siteY, [eng.id], false);
        expect(structure).not.toBeNull();
        expect(eng.orders[0]?.kind).toBe('build');
        expect(eng.path).not.toBeNull();
        expect(eng.path!.length).toBeGreaterThan(0);
    });

    it('settles and builds when parked at the path-snapped approach cell', () => {
        // Reproduces the "jittery dance": path goal is nearest passable outside the
        // footprint; arrival can stop ARRIVAL short of that cell, leaving the engineer
        // just outside the old settle range so it repaths forever instead of building.
        const state = makeTestState(1);
        state.phase = 'playing';
        state.economies[0]!.mass = 500;
        state.economies[0]!.energy = 2000;

        const hq = Object.values(state.structures).find(s => s.type === 'hq')!;
        let siteX = 0;
        let siteY = 0;
        let found = false;
        for (let attempt = 0; attempt < 80 && !found; attempt++) {
            const angle = (attempt / 80) * Math.PI * 2;
            const d = 200 + (attempt % 10) * 30;
            const x = hq.x + Math.cos(angle) * d;
            const y = hq.y + Math.sin(angle) * d;
            if (!validatePlacement(state, 'tower', x, y).ok) continue;
            siteX = x;
            siteY = y;
            found = true;
        }
        expect(found).toBe(true);

        const blueprint = applyPlaceStructure(state, 0, 'tower', siteX, siteY, [], false);
        expect(blueprint).not.toBeNull();

        const approach = findNearestPassable(
            state.arena,
            blueprint!.x,
            blueprint!.y,
            UNIT_TYPES.engineer.canCrossWater
        );
        const dx = approach.x - blueprint!.x;
        const dy = approach.y - blueprint!.y;
        const len = Math.hypot(dx, dy) || 1;
        // Stand just outside the approach cell along the radial — within arrival of the
        // path goal, but beyond (radius + unit + pad + arrival) of the structure center.
        const outward = WARFRONT_CONSTANTS.ARRIVAL_BASE_DIST * 0.95;
        const eng = addUnit(state, {
            owner: 0,
            type: 'engineer',
            x: approach.x + (dx / len) * outward,
            y: approach.y + (dy / len) * outward
        });

        applyCommand(
            state,
            0,
            [eng.id],
            {
                kind: 'build',
                x: blueprint!.x,
                y: blueprint!.y,
                targetId: blueprint!.id
            },
            false
        );

        const progressBefore = blueprint!.buildProgress;
        for (let i = 0; i < 30; i++) simulateTick(state);

        expect(eng.path).toBeNull();
        expect(blueprint!.buildProgress).toBeGreaterThan(progressBefore);
    });

    it('keeps the build order when pathfinding fails', () => {
        const state = makeTestState(1, { arenaId: 'frostRift' });
        state.phase = 'playing';
        for (const id of Object.keys(state.units)) delete state.units[id];

        const hq = Object.values(state.structures).find(s => s.type === 'hq')!;
        let spot: { x: number; y: number } | null = null;
        for (let r = 200; r < 500; r += 30) {
            for (let a = 0; a < Math.PI * 2; a += Math.PI / 10) {
                const x = hq.x + Math.cos(a) * r;
                const y = hq.y + Math.sin(a) * r;
                if (validatePlacement(state, 'powerPlant', x, y).ok) {
                    spot = { x, y };
                    break;
                }
            }
            if (spot) break;
        }
        expect(spot).not.toBeNull();

        const eng = addUnit(state, { owner: 0, type: 'engineer', x: spot!.x + 300, y: spot!.y });
        const grid = normalizeArenaWalkable(state.arena);
        const col = worldToCol(eng.x);
        const row = worldToRow(eng.y);
        for (let dr = -2; dr <= 2; dr++) {
            for (let dc = -2; dc <= 2; dc++) {
                if (dr === 0 && dc === 0) continue;
                const c = col + dc;
                const r = row + dr;
                if (c < 0 || r < 0 || c >= state.arena.cols || r >= state.arena.rows) continue;
                grid[cellIndex(state.arena, c, r)] = 0;
            }
        }
        syncWalkablePacked(state.arena);

        const structure = applyPlaceStructure(state, 0, 'powerPlant', spot!.x, spot!.y, [eng.id], false);
        expect(structure).not.toBeNull();
        expect(eng.orders[0]?.kind).toBe('build');

        simulateTick(state);
        expect(eng.orders[0]?.kind).toBe('build');
        expect(eng.orders[0]?.targetId).toBe(structure!.id);
    });
});
