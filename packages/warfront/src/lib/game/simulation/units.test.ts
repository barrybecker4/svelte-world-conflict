import { describe, expect, it } from 'vitest';
import { applyPlaceStructure } from '$lib/game/actions/commands';
import { UNIT_TYPES } from '$lib/game/constants/unitTypes';
import type { UnitState, WarfrontState } from '$lib/game/entities/gameTypes';
import { validatePlacement } from '$lib/game/simulation/placement';
import { SpatialHash } from '$lib/game/simulation/spatialHash';
import { simulateTick } from '$lib/game/simulation/tick';
import { engageOrChase } from '$lib/game/simulation/units';
import { makeTestState } from '$lib/game/state/testStateFactory';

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
        // powerPlant radius 20 + engineer 9 + pad 14 + arrival 20 = 63; near band ~110.
        const nearBand = 110;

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
});
