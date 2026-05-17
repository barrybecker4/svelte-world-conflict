import {
    CHARACTER_CLASSES,
    normalizeCharacterClass,
    normalizeCharacterRace,
    type CharacterClass,
    type CharacterRace
} from './characterOptions';

/**
 * AD&D 1e Player's Handbook single-class limits, mapped to 5e class names.
 * Barbarian/Monk/Ranger/Paladin/Bard/Sorcerer/Warlock fill the nearest 1e role where noted.
 * Dragonborn and Tiefling are not in 1e; analogs are noted in comments below.
 */
const ALLOWED_CLASSES_BY_RACE: Record<CharacterRace, readonly CharacterClass[]> = {
    Human: CHARACTER_CLASSES,
    // PHB: fighter, thief, cleric
    Dwarf: ['Fighter', 'Barbarian', 'Rogue', 'Cleric'],
    // PHB: fighter, magic-user, thief (no cleric, paladin, druid)
    Elf: ['Fighter', 'Ranger', 'Rogue', 'Wizard', 'Sorcerer', 'Warlock'],
    // PHB: fighter, thief, cleric, illusionist
    Gnome: ['Fighter', 'Rogue', 'Cleric', 'Wizard'],
    // PHB: fighter, cleric, ranger, magic-user, thief
    'Half-Elf': ['Fighter', 'Cleric', 'Ranger', 'Rogue', 'Wizard', 'Sorcerer', 'Warlock'],
    // PHB: fighter, thief only
    Halfling: ['Fighter', 'Rogue'],
    // UA: fighter, cleric, thief
    'Half-Orc': ['Fighter', 'Barbarian', 'Cleric', 'Rogue'],
    // Analog: half-orc-style martial (UA dragon-related races were not in 1e PHB)
    Dragonborn: ['Fighter', 'Barbarian', 'Cleric', 'Paladin', 'Sorcerer'],
    // Analog: half-elf thief/magic-user lean
    Tiefling: ['Fighter', 'Rogue', 'Bard', 'Warlock', 'Sorcerer', 'Wizard']
};

export function allowedClassesForRace(race: CharacterRace): CharacterClass[] {
    return [...ALLOWED_CLASSES_BY_RACE[race]];
}

export function isRaceClassAllowed(race: string, charClass: string): boolean {
    const normalizedRace = normalizeCharacterRace(race);
    const normalizedClass = normalizeCharacterClass(charClass);
    if (!normalizedRace || !normalizedClass) return false;
    return ALLOWED_CLASSES_BY_RACE[normalizedRace].includes(normalizedClass);
}

export function countAllowedRaceClassCombos(): number {
    let n = 0;
    for (const classes of Object.values(ALLOWED_CLASSES_BY_RACE)) {
        n += classes.length;
    }
    return n;
}
