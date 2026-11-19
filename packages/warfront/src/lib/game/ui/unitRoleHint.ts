import { UNIT_TYPES, type UnitTypeId } from '#lib/game/constants/unitTypes.js';

/** One sentence on what the unit is good for. Shown on produce-button tooltips. */
const UNIT_ROLE_HINTS: Record<UnitTypeId, string> = {
    engineer: 'Builds and repairs structures. Not a fighter, and can ford rivers.',
    scout: 'Fast vision with a weak gun, and can ford rivers.',
    tank: 'Fights on the front line with direct fire.',
    mobileArtillery: 'Long-range splash from behind the line. Fragile.',
    heavyTank: 'Slow, tough brawler with a heavier gun.',
    rocketTruck: 'Long-range blast. Fragile.',
    plasmaEngine: 'Longest range, instant laser hits — strong vs single targets and structures.',
    infernalHowitzer: 'Fireball splash clears clumps.',
    stormColossus: 'Highest HP and burst damage — a shock brawler up close.'
};

export function unitRoleHint(type: UnitTypeId): string {
    return UNIT_ROLE_HINTS[type];
}

/** Native tooltip for a factory produce button. */
export function produceButtonTitle(type: UnitTypeId): string {
    const def = UNIT_TYPES[type];
    return `${def.name} — ${unitRoleHint(type)} ${def.massCost} mass, ${def.energyCost} energy. Tap to queue, long-press or right-click to toggle auto-build.`;
}
