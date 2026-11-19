import { WARFRONT_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { STRUCTURE_TYPES } from '#lib/game/constants/structureTypes.js';
import { UNIT_TYPES } from '#lib/game/constants/unitTypes.js';
import {
    effectiveStructureMaxHp,
    effectiveUnitMaxHp,
    effectiveUnitStats
} from '#lib/game/research/researchEffects.js';
import type { StructureState, UnitState, WarfrontState } from '#lib/game/entities/gameTypes.js';
import { initializeShieldPool } from '#lib/game/simulation/combat/damage.js';
import type { DrainRequest } from '#lib/game/simulation/economy/factorySpawn.js';
import { dist, entityRadius, isStructureComplete, sortedIds } from '#lib/game/simulation/entityHelpers.js';
import { areAllied } from '#lib/game/teams/teams.js';

/** Extra reach beyond target + unit radii for contributing build/repair power. */
export const BUILD_RANGE_PAD = 14;

export type BuildTarget = UnitState | StructureState;

export interface BuildBeamLink {
    unitId: string;
    targetId: string;
    fromX: number;
    fromY: number;
    toX: number;
    toY: number;
}

/**
 * Distance at which an engineer settles and contributes (no path weaving).
 *
 * Pathfinding aims at the nearest passable cell outside the blocked footprint
 * (often a diagonal neighbor ~CELL_SIZE from the continuous radius), and movement
 * can stop ARRIVAL_BASE_DIST short of that waypoint. Without both pads, builders
 * sit just outside settle range and repath forever (jittery "dance" beside the site).
 */
export function builderSettleRange(unit: UnitState, target: BuildTarget): number {
    return (
        entityRadius(target) +
        UNIT_TYPES[unit.type].radius +
        BUILD_RANGE_PAD +
        WARFRONT_CONSTANTS.ARRIVAL_BASE_DIST +
        WARFRONT_CONSTANTS.CELL_SIZE
    );
}

/** True when the builder is close enough to work the target (beams + build/repair power). */
export function isBuilderOnSite(unit: UnitState, target: BuildTarget): boolean {
    return dist(unit.x, unit.y, target.x, target.y) <= builderSettleRange(unit, target);
}

/**
 * Active build|assist job with path cleared and builder on-site.
 * Shared gate for build power, beams, and build hum.
 */
function activeBuildJob(
    state: WarfrontState,
    unit: UnitState
): { target: BuildTarget; targetId: string } | null {
    const order = unit.orders[0];
    if (!order || (order.kind !== 'build' && order.kind !== 'assist') || !order.targetId) {
        return null;
    }
    if (unit.path !== null) return null;
    const target = state.structures[order.targetId] ?? state.units[order.targetId];
    if (!target || !isBuilderOnSite(unit, target)) return null;
    if ('orders' in target && target.id === unit.id) return null;
    return { target, targetId: order.targetId };
}

/**
 * Ally on-site build/assist power keyed by target id.
 * Builder's research scales buildPower; the structure/unit owner pays.
 */
export function collectBuildPower(state: WarfrontState, slot: number): Map<string, number> {
    const buildPowerByTarget = new Map<string, number>();
    for (const id of sortedIds(state.units)) {
        const unit = state.units[id]!;
        if (!areAllied(state, unit.owner, slot)) continue;
        const job = activeBuildJob(state, unit);
        if (!job || job.target.owner !== slot) continue;
        const power = effectiveUnitStats(unit.type, state.research[unit.owner]?.unlocked ?? [])
            .buildPower;
        if (power <= 0) continue;
        buildPowerByTarget.set(job.targetId, (buildPowerByTarget.get(job.targetId) ?? 0) + power);
    }
    return buildPowerByTarget;
}

/**
 * On-site engineer → structure/unit links (same gate as build power / build hum).
 */
export function collectBuildBeamLinks(state: WarfrontState): BuildBeamLink[] {
    const links: BuildBeamLink[] = [];
    for (const id of Object.keys(state.units)) {
        const unit = state.units[id]!;
        const job = activeBuildJob(state, unit);
        if (!job) continue;
        links.push({
            unitId: id,
            targetId: job.target.id,
            fromX: unit.x,
            fromY: unit.y,
            toX: job.target.x,
            toY: job.target.y
        });
    }
    return links;
}

/** True when a local engineer is stopped at a build/assist target. */
export function hasActiveBuildWork(state: WarfrontState, slot: number): boolean {
    for (const id of Object.keys(state.units)) {
        const unit = state.units[id]!;
        if (unit.owner !== slot) continue;
        if (activeBuildJob(state, unit)) return true;
    }
    return false;
}

/**
 * Append construction drains for incomplete structures and repair drains for
 * damaged complete structures/units that have engineer build power this tick.
 * Completion side effects (structuresBuilt, Shield pool) stay in the apply closure.
 */
export function appendEngineerWorkDrains(
    state: WarfrontState,
    structures: StructureState[],
    buildPowerByTarget: Map<string, number>,
    unlocked: ReadonlySet<string>,
    dtSec: number,
    slot: number,
    requests: DrainRequest[]
): void {
    for (const s of structures) {
        const def = STRUCTURE_TYPES[s.type];
        if (!isStructureComplete(s)) {
            pushConstructionDrain(
                state,
                s,
                def,
                buildPowerByTarget.get(s.id) ?? 0,
                unlocked,
                dtSec,
                requests
            );
            continue;
        }
        const power = buildPowerByTarget.get(s.id) ?? 0;
        const maxHp = effectiveStructureMaxHp(s.type, unlocked);
        if (s.hp < maxHp) {
            pushRepairDrain(
                s,
                maxHp,
                def.massCost,
                def.energyCost,
                def.buildTimeSec,
                power,
                dtSec,
                requests
            );
        }
    }

    for (const id of sortedIds(state.units)) {
        const unit = state.units[id]!;
        if (unit.owner !== slot) continue;
        const power = buildPowerByTarget.get(unit.id) ?? 0;
        if (power <= 0) continue;
        const maxHp = effectiveUnitMaxHp(unit.type, unlocked);
        if (unit.hp >= maxHp) continue;
        const def = UNIT_TYPES[unit.type];
        pushRepairDrain(unit, maxHp, def.massCost, def.energyCost, def.buildTimeSec, power, dtSec, requests);
    }
}

function pushConstructionDrain(
    state: WarfrontState,
    s: StructureState,
    def: (typeof STRUCTURE_TYPES)[StructureState['type']],
    power: number,
    unlocked: ReadonlySet<string>,
    dtSec: number,
    requests: DrainRequest[]
): void {
    if (power <= 0) return;
    // Engineer is on-site: mark construction begun even if resources fully stall this tick,
    // so enemies can contest the site (queued blueprints stay invulnerable until then).
    if (s.buildProgress <= 0) s.buildProgress = Number.EPSILON;
    const maxHp = effectiveStructureMaxHp(s.type, unlocked);
    const rate = (power * dtSec) / def.buildTimeSec;
    requests.push({
        mass: def.massCost * rate,
        energy: def.energyCost * rate,
        apply: stall => {
            const before = s.buildProgress;
            s.buildProgress = Math.min(1, s.buildProgress + rate * stall);
            s.hp = Math.min(maxHp, s.hp + maxHp * rate * stall);
            if (s.buildProgress >= 1) {
                s.hp = Math.max(s.hp, maxHp * 0.5);
                if (before < 1) {
                    const owner = state.players.find(p => p.slotIndex === s.owner);
                    if (owner) owner.structuresBuilt++;
                    if (s.type === 'shieldGenerator') {
                        initializeShieldPool(s);
                    }
                }
            }
        }
    });
}

/** Restore HP on a damaged complete structure or unit (same cost curve as construction). */
function pushRepairDrain(
    entity: { hp: number },
    maxHp: number,
    massCost: number,
    energyCost: number,
    buildTimeSec: number,
    power: number,
    dtSec: number,
    requests: DrainRequest[]
): void {
    if (power <= 0 || maxHp <= 0 || entity.hp >= maxHp) return;
    const rate = (power * dtSec) / buildTimeSec;
    requests.push({
        mass: massCost * rate,
        energy: energyCost * rate,
        apply: stall => {
            entity.hp = Math.min(maxHp, entity.hp + maxHp * rate * stall);
        }
    });
}
