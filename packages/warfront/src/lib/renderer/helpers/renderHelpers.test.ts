import { describe, expect, it } from 'vitest';
import { UNIT_TYPES } from '#lib/game/constants/unitTypes.js';
import type { StructureState, UnitState, WarfrontState } from '#lib/game/entities/gameTypes.js';
import { normalizeArenaWalkable, syncWalkablePacked } from '#lib/game/maps/normalizeArena.js';
import { makeTestState } from '#lib/game/state/testStateFactory.js';
import {
    blockedCellRuns,
    cellRuns,
    collectBuildBeamLinks,
    explosionVisual,
    hashString,
    lerpAngle,
    lightningBoltPoints,
    projectileFlightPose,
    terrainObstacleWalkable,
    underConstructionAlpha,
    waterCellRuns
} from '#lib/renderer/helpers/renderHelpers.js';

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

function addStructure(state: WarfrontState, partial: Partial<StructureState> & Pick<StructureState, 'owner' | 'type' | 'x' | 'y'>): StructureState {
    const s: StructureState = {
        id: `s_${state.nextEntityId++}`,
        hp: 100,
        buildProgress: 0.4,
        buildQueue: [],
        production: null,
        autoBuild: [],
        rallyX: null,
        rallyY: null,
        mineId: null,
        targetId: null,
        fireCooldown: 0,
        scanCooldown: 0,
        holdFire: false,
        heading: 0,
        blockedCells: [],
        shieldPool: 0,
        shieldQuietTicks: 0,
        ...partial
    };
    state.structures[s.id] = s;
    return s;
}

describe('lerpAngle', () => {
    it('interpolates the short way across ±π', () => {
        const a = Math.PI - 0.1;
        const b = -Math.PI + 0.1;
        const mid = lerpAngle(a, b, 0.5);
        expect(Math.abs(mid)).toBeGreaterThan(Math.PI - 0.2);
    });

    it('is identity at t=0 and t=1', () => {
        expect(lerpAngle(0.5, 1.5, 0)).toBeCloseTo(0.5);
        expect(lerpAngle(0.5, 1.5, 1)).toBeCloseTo(1.5);
    });
});

describe('hashString', () => {
    it('is stable and sensitive to input', () => {
        expect(hashString('a')).toBe(hashString('a'));
        expect(hashString('a')).not.toBe(hashString('b'));
    });
});

describe('underConstructionAlpha', () => {
    it('fades from blueprint to solid', () => {
        expect(underConstructionAlpha(0)).toBeCloseTo(0.35);
        expect(underConstructionAlpha(0.5)).toBeCloseTo(0.6);
        expect(underConstructionAlpha(1)).toBe(1);
        expect(underConstructionAlpha(1.2)).toBe(1);
    });
});

describe('projectileFlightPose', () => {
    it('starts at origin and ends at target', () => {
        const start = projectileFlightPose(0, 0, 100, 0, 0, 10, 0);
        expect(start.x).toBeCloseTo(0);
        expect(start.y).toBeCloseTo(0);
        expect(start.arcHeight).toBeCloseTo(0);

        const end = projectileFlightPose(0, 0, 100, 0, 10, 10, 0);
        expect(end.x).toBeCloseTo(100);
        expect(end.progress).toBe(1);
        expect(end.arcHeight).toBeCloseTo(0);
    });

    it('peaks mid-flight', () => {
        const mid = projectileFlightPose(0, 0, 100, 0, 5, 10, 0);
        expect(mid.x).toBeCloseTo(50);
        expect(mid.arcHeight).toBeGreaterThan(10);
    });

    it('fails fast on invalid ticksTotal', () => {
        expect(() => projectileFlightPose(0, 0, 1, 1, 0, 0, 0)).toThrow(/ticksTotal/);
    });
});

describe('explosionVisual', () => {
    it('shrinks fade as ticks drain', () => {
        const birth = explosionVisual('medium', 10);
        expect(birth.life).toBeCloseTo(0);
        expect(birth.fade).toBeCloseTo(1);

        const death = explosionVisual('medium', 0);
        expect(death.life).toBeCloseTo(1);
        expect(death.fade).toBeCloseTo(0);
    });

    it('gives large blasts a longer lifetime', () => {
        expect(explosionVisual('large', 30).totalTicks).toBe(30);
        expect(explosionVisual('small', 10).totalTicks).toBe(10);
        expect(explosionVisual('large', 30).maxRadius).toBeGreaterThan(explosionVisual('small', 10).maxRadius);
    });
});

describe('collectBuildBeamLinks', () => {
    it('includes on-site build and assist, skips pathing, remote, and missing targets', () => {
        const state = makeTestState(1);
        const site = addStructure(state, { owner: 0, type: 'powerPlant', x: 200, y: 200, buildProgress: 0.3 });
        const factory = addStructure(state, {
            owner: 0,
            type: 'factory',
            x: 400,
            y: 200,
            buildProgress: 1
        });

        const building = addUnit(state, { owner: 0, type: 'engineer', x: 210, y: 210 });
        building.orders = [{ kind: 'build', x: site.x, y: site.y, targetId: site.id }];
        building.path = null;

        const assisting = addUnit(state, { owner: 0, type: 'engineer', x: 410, y: 210 });
        assisting.orders = [{ kind: 'assist', x: factory.x, y: factory.y, targetId: factory.id }];
        assisting.path = null;

        const pathing = addUnit(state, { owner: 0, type: 'engineer', x: 100, y: 100 });
        pathing.orders = [{ kind: 'build', x: site.x, y: site.y, targetId: site.id }];
        pathing.path = [{ x: 150, y: 150 }];

        // Far away with path null must not draw a false "working" beam.
        const remote = addUnit(state, { owner: 0, type: 'engineer', x: 50, y: 50 });
        remote.orders = [{ kind: 'build', x: site.x, y: site.y, targetId: site.id }];
        remote.path = null;

        const orphan = addUnit(state, { owner: 0, type: 'engineer', x: 50, y: 80 });
        orphan.orders = [{ kind: 'build', x: 0, y: 0, targetId: 'missing' }];
        orphan.path = null;

        const idle = addUnit(state, { owner: 0, type: 'engineer', x: 60, y: 60 });

        const links = collectBuildBeamLinks(state);
        expect(links.map(l => l.unitId).sort()).toEqual([assisting.id, building.id].sort());
        expect(links.find(l => l.unitId === building.id)?.targetId).toBe(site.id);
        expect(links.find(l => l.unitId === assisting.id)?.targetId).toBe(factory.id);
        expect(
            links.some(
                l =>
                    l.unitId === pathing.id ||
                    l.unitId === remote.id ||
                    l.unitId === orphan.id ||
                    l.unitId === idle.id
            )
        ).toBe(false);
    });
});

describe('lightningBoltPoints', () => {
    it('is deterministic and bookended by endpoints', () => {
        const a = lightningBoltPoints(0, 0, 100, 0, 12345, 5);
        const b = lightningBoltPoints(0, 0, 100, 0, 12345, 5);
        expect(a).toEqual(b);
        expect(a[0]).toEqual({ x: 0, y: 0 });
        expect(a.at(-1)).toEqual({ x: 100, y: 0 });
        expect(a.length).toBe(7);
        // Midpoints should wobble off the straight line for a non-trivial seed.
        expect(a.some(p => Math.abs(p.y) > 0.01)).toBe(true);
    });
});

describe('blockedCellRuns', () => {
    it('run-length encodes blocked cells per row', () => {
        // 4x2 grid: row0 all walkable; row1 blocked cols 1-2
        const walkable = [
            1, 1, 1, 1,
            1, 0, 0, 1
        ];
        expect(blockedCellRuns(walkable, 4, 2)).toEqual([{ col: 1, row: 1, widthCells: 2 }]);
    });

    it('merges full-row blocks', () => {
        const walkable = [0, 0, 0];
        expect(blockedCellRuns(walkable, 3, 1)).toEqual([{ col: 0, row: 0, widthCells: 3 }]);
    });
});

describe('cellRuns / waterCellRuns', () => {
    it('shares encoding with blocked and water wrappers', () => {
        const grid = [0, 1, 1, 0];
        expect(cellRuns(grid, 4, 1, v => v === 1)).toEqual([{ col: 1, row: 0, widthCells: 2 }]);
        expect(waterCellRuns(grid, 4, 1)).toEqual([{ col: 1, row: 0, widthCells: 2 }]);
        expect(blockedCellRuns(grid, 4, 1)).toEqual([
            { col: 0, row: 0, widthCells: 1 },
            { col: 3, row: 0, widthCells: 1 }
        ]);
    });
});

describe('collectBuildBeamLinks unit assist', () => {
    it('links engineers assisting units (repair) by targetId', () => {
        const state = makeTestState(1);
        const damaged = addUnit(state, { owner: 0, type: 'tank', x: 300, y: 300 });
        damaged.hp = 10;
        const engineer = addUnit(state, { owner: 0, type: 'engineer', x: 305, y: 305 });
        engineer.orders = [{ kind: 'assist', x: damaged.x, y: damaged.y, targetId: damaged.id }];
        engineer.path = null;

        const links = collectBuildBeamLinks(state);
        expect(links).toHaveLength(1);
        expect(links[0]!.targetId).toBe(damaged.id);
        expect(state.structures[damaged.id]).toBeUndefined();
        expect(state.units[damaged.id]).toBeDefined();
    });
});

describe('terrainObstacleWalkable', () => {
    it('treats structure footprints as walkable for terrain paint while keeping natural blocks', () => {
        const state = makeTestState(1);
        const live = normalizeArenaWalkable(state.arena);
        const footprintIdx = [...Object.values(state.structures)].flatMap(s => s.blockedCells);
        expect(footprintIdx.length).toBeGreaterThan(0);
        for (const idx of footprintIdx) {
            expect(live[idx]).toBe(0);
        }

        // Mark a natural obstacle outside any structure footprint.
        let naturalIdx = -1;
        for (let i = 0; i < live.length; i++) {
            if (live[i] === 1 && !footprintIdx.includes(i)) {
                naturalIdx = i;
                break;
            }
        }
        expect(naturalIdx).toBeGreaterThanOrEqual(0);
        live[naturalIdx] = 0;
        syncWalkablePacked(state.arena);

        const visual = terrainObstacleWalkable(state);
        for (const idx of footprintIdx) {
            expect(visual[idx]).toBe(1);
        }
        expect(visual[naturalIdx]).toBe(0);
        // Pathfinding grid unchanged.
        expect(normalizeArenaWalkable(state.arena)[footprintIdx[0]!]).toBe(0);
    });
});
