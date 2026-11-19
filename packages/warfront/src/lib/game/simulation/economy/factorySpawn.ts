import { STRUCTURE_TYPES } from '#lib/game/constants/structureTypes.js';
import { UNIT_TYPES, type UnitTypeId } from '#lib/game/constants/unitTypes.js';
import { findNearestClearance } from '#lib/game/maps/grid.js';
import { normalizeAutoBuild } from '#lib/game/maps/normalizeArena.js';
import { effectiveUnitMaxHp } from '#lib/game/research/researchEffects.js';
import type { StructureState, UnitState, WarfrontState } from '#lib/game/entities/gameTypes.js';
import { countUnits, nextEntityId } from '#lib/game/simulation/entityHelpers.js';
import { setUnitDestination } from '#lib/game/simulation/units/movement.js';

export interface DrainRequest {
    mass: number;
    energy: number;
    apply: (stall: number) => void;
}

/** Explicit rally, or the same default spawn offset used when a factory has none set. */
export function resolveRallyPoint(structure: StructureState): { x: number; y: number } {
    if (structure.rallyX !== null && structure.rallyY !== null) {
        return { x: structure.rallyX, y: structure.rallyY };
    }
    const radius = STRUCTURE_TYPES[structure.type].radius;
    return { x: structure.x, y: structure.y + radius + 40 };
}

export function isAtUnitCap(state: WarfrontState, slot: number): boolean {
    return countUnits(state, slot) >= state.gameplaySettings.unitCap;
}

/**
 * Queue / advance factory production. When a unit finishes at the cap, hold
 * production at progress >= 1 (no further drain) until the cap frees.
 */
export function queueFactoryWork(
    state: WarfrontState,
    factory: StructureState,
    requests: DrainRequest[],
    assistPower: number,
    dtSec: number,
    slot: number
): void {
    if (!factory.production) {
        // Live rooms may still carry pre-list `autoBuild: null` until migrate runs.
        factory.autoBuild = normalizeAutoBuild(factory.autoBuild);
        const queued = factory.buildQueue[0] ?? null;
        const nextAuto = factory.autoBuild[0] ?? null;
        const nextType = queued ?? nextAuto;
        if (nextType) {
            if (isAtUnitCap(state, slot)) return;
            if (queued) {
                factory.buildQueue.shift();
            } else {
                // Round-robin: move the started type to the end of the auto-build list.
                factory.autoBuild.push(factory.autoBuild.shift()!);
            }
            factory.production = { unitType: nextType, progress: 0 };
        }
    }

    const production = factory.production;
    if (!production) return;

    if (production.progress >= 1) {
        if (!isAtUnitCap(state, slot)) {
            factory.production = null;
            spawnUnitFromFactory(state, factory, production.unitType);
        }
        return;
    }

    const def = UNIT_TYPES[production.unitType];
    const power = 1 + assistPower;
    const rate = (power * dtSec) / def.buildTimeSec;
    requests.push({
        mass: def.massCost * rate,
        energy: def.energyCost * rate,
        apply: stall => {
            production.progress = Math.min(1, production.progress + rate * stall);
            if (production.progress >= 1 && !isAtUnitCap(state, slot)) {
                factory.production = null;
                spawnUnitFromFactory(state, factory, production.unitType);
            }
        }
    });
}

export function spawnUnitFromFactory(
    state: WarfrontState,
    factory: StructureState,
    unitType: UnitTypeId
): void {
    const def = UNIT_TYPES[unitType];
    const structDef = STRUCTURE_TYPES[factory.type];
    const rally = resolveRallyPoint(factory);
    const angle = Math.atan2(rally.y - factory.y, rally.x - factory.x);
    const spawnDist = structDef.radius + def.radius + 6;
    const rawX = factory.x + Math.cos(angle) * spawnDist;
    const rawY = factory.y + Math.sin(angle) * spawnDist;
    const spawn = findNearestClearance(state.arena, rawX, rawY, def.radius, def.canCrossWater);

    const unit: UnitState = {
        id: nextEntityId(state, 'u'),
        owner: factory.owner,
        type: unitType,
        x: spawn.x,
        y: spawn.y,
        heading: angle,
        hp: effectiveUnitMaxHp(unitType, state.research[factory.owner]?.unlocked ?? []),
        path: null,
        orders: [],
        targetId: null,
        fireCooldown: 0,
        scanCooldown: 0
    };
    state.units[unit.id] = unit;

    const player = state.players.find(p => p.slotIndex === factory.owner);
    if (player) player.unitsBuilt++;

    if (factory.rallyX !== null && factory.rallyY !== null) {
        unit.orders.push({ kind: 'attackMove', x: factory.rallyX, y: factory.rallyY });
        setUnitDestination(state, unit, factory.rallyX, factory.rallyY);
    }
}
