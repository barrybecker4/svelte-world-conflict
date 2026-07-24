import { WARFRONT_CONSTANTS } from '$lib/game/constants/gameConstants';
import { UNIT_TYPES } from '$lib/game/constants/unitTypes';
import type { StructureState, UnitState } from '$lib/game/entities/gameTypes';
import { dist, entityRadius } from '$lib/game/simulation/entityHelpers';

/** Extra reach beyond structure + unit radii for contributing build power. */
export const BUILD_RANGE_PAD = 14;

/** Distance at which an engineer settles and contributes (no path weaving). */
export function builderSettleRange(unit: UnitState, target: StructureState): number {
    return entityRadius(target) + UNIT_TYPES[unit.type].radius + BUILD_RANGE_PAD + WARFRONT_CONSTANTS.ARRIVAL_BASE_DIST;
}

/** True when the builder is close enough to work the structure (beams + build power). */
export function isBuilderOnSite(unit: UnitState, target: StructureState): boolean {
    return dist(unit.x, unit.y, target.x, target.y) <= builderSettleRange(unit, target);
}
