import type { UnitTypeId } from '#lib/game/constants/unitTypes.js';

export const EXPERIMENTAL_UNIT_TYPES = new Set<UnitTypeId>([
    'plasmaEngine',
    'infernalHowitzer',
    'stormColossus'
]);

export function isExperimentalUnitType(type: string): type is UnitTypeId {
    return EXPERIMENTAL_UNIT_TYPES.has(type as UnitTypeId);
}

export function experimentalAttackPulseDurationSec(type: string): number {
    return type === 'infernalHowitzer' ? 0.4 : 0.28;
}

/** True when fireCooldown rose vs last sync (not first observation). */
export function shouldTriggerAttackPulse(
    prevFireCooldown: number | null,
    fireCooldown: number
): boolean {
    if (prevFireCooldown === null) return false;
    return fireCooldown > prevFireCooldown;
}
