import type { StructureState, WarfrontState } from '#lib/game/entities/gameTypes.js';
import { WARFRONT_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { acquireTarget, fireAt, structureWeapon } from '#lib/game/simulation/combat/combat.js';
import { entityRadius, getEntity, dist, isConstructionBegun, isStructureComplete } from '#lib/game/simulation/entityHelpers.js';
import type { SpatialHash } from '#lib/game/simulation/spatialHash.js';
import { isUnit } from '#lib/game/simulation/spatialHash.js';
import { areAllied } from '#lib/game/teams/teams.js';

/** Combat step for towers, artillery emplacements, and the HQ's defense gun. */
export function stepStructureCombat(state: WarfrontState, structure: StructureState, hash: SpatialHash, dtSec: number): void {
    if (!isStructureComplete(structure)) return;
    const weapon = structureWeapon(state, structure);
    if (!weapon) return;

    if (structure.fireCooldown > 0) structure.fireCooldown -= dtSec;
    if (structure.scanCooldown > 0) structure.scanCooldown -= 1;

    if (structure.holdFire) {
        structure.targetId = null;
        return;
    }

    if (structure.targetId) {
        const target = getEntity(state, structure.targetId);
        if (
            !target ||
            areAllied(state, target.owner, structure.owner) ||
            (!isUnit(target) && !isConstructionBegun(target)) ||
            dist(structure.x, structure.y, target.x, target.y) > weapon.range + entityRadius(target)
        ) {
            structure.targetId = null;
        }
    }

    if (!structure.targetId && structure.scanCooldown <= 0) {
        structure.scanCooldown = WARFRONT_CONSTANTS.TARGET_SCAN_INTERVAL_TICKS;
        structure.targetId = acquireTarget(state, hash, structure.x, structure.y, structure.owner, weapon.range);
    }

    if (structure.targetId) {
        const target = getEntity(state, structure.targetId);
        if (target) {
            structure.heading = Math.atan2(target.y - structure.y, target.x - structure.x);
            fireAt(state, structure, weapon, structure.targetId, structure);
        }
    }
}
