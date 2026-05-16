export const CHARACTER_CLASSES = [
    'Barbarian',
    'Bard',
    'Cleric',
    'Druid',
    'Fighter',
    'Monk',
    'Paladin',
    'Ranger',
    'Rogue',
    'Sorcerer',
    'Warlock',
    'Wizard'
] as const;

export const CHARACTER_RACES = [
    'Dragonborn',
    'Dwarf',
    'Elf',
    'Gnome',
    'Half-Elf',
    'Halfling',
    'Half-Orc',
    'Human',
    'Tiefling'
] as const;

export type CharacterClass = (typeof CHARACTER_CLASSES)[number];
export type CharacterRace = (typeof CHARACTER_RACES)[number];

const CLASS_BY_LOWER = new Map(CHARACTER_CLASSES.map((c) => [c.toLowerCase(), c]));
const RACE_BY_LOWER = new Map(CHARACTER_RACES.map((r) => [r.toLowerCase(), r]));

export function normalizeCharacterClass(value: string): CharacterClass | undefined {
    return CLASS_BY_LOWER.get(value.trim().toLowerCase());
}

export function normalizeCharacterRace(value: string): CharacterRace | undefined {
    return RACE_BY_LOWER.get(value.trim().toLowerCase());
}
