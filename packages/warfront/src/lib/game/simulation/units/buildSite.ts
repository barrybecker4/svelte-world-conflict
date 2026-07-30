import { WARFRONT_CONSTANTS } from '$lib/game/constants/gameConstants';
import { UNIT_TYPES } from '$lib/game/constants/unitTypes';
import type { StructureState, UnitState } from '$lib/game/entities/gameTypes';
import { dist, entityRadius } from '$lib/game/simulation/entityHelpers';

/** Extra reach beyond target + unit radii for contributing build/repair power. */
export const BUILD_RANGE_PAD = 14;

export type BuildTarget = UnitState | StructureState;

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
