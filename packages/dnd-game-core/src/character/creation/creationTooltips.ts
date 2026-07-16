import type { AbilityKey } from '../../ability/abilityGeneration';
import { classAbilityPriority } from '../../ability/abilityGeneration';
import { RACE_ABILITY_DELTAS } from '../../ability/adnd1eAbilityModifiers';
import { CHARACTER_CLASSES, type CharacterClass, type CharacterGender, type CharacterRace } from '../characterOptions';
import { formatPronounsLabel } from '../helpers/characterPronouns';
import { allowedClassesForRace } from '../raceClassRestrictions';
import { classFeatureNames, raceFeatureNames } from './characterLoadouts';

const ABILITY_ORDER: AbilityKey[] = ['STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA'];

const RACE_DESCRIPTIONS: Record<CharacterRace, string> = {
    Human: 'Adaptable and ambitious; can pursue any class.',
    Dwarf: 'Stout and hardy folk of mountain halls, known for resilience and craft.',
    Elf: 'Graceful and long-lived, keen of eye and wary of magical sleep.',
    Gnome: 'Small, clever inventors and illusionists with a knack for magic.',
    'Half-Elf': 'Born of two worlds; versatile adventurers with elven heritage.',
    Halfling: 'Small and lucky folk who slip through danger with surprising bravery.',
    'Half-Orc': 'Powerful and relentless; often feared, rarely overlooked.',
    Dragonborn: 'Dragon-blooded warriors with a devastating breath weapon.',
    Tiefling: 'Infernal-touched outcasts with fire resistance and darkvision.'
};

const CLASS_DESCRIPTIONS: Record<CharacterClass, string> = {
    Barbarian: 'Primal warrior who channels rage for brutal melee combat.',
    Bard: 'Jack-of-all-trades performer who weaves magic through song and wit.',
    Cleric: 'Divine spellcaster and healer empowered by a chosen domain.',
    Druid: 'Guardian of nature who casts primal magic and speaks Druidic.',
    Fighter: 'Master of arms with fighting styles and battlefield endurance.',
    Monk: 'Disciplined martial artist who fights unarmored with body and spirit.',
    Paladin: 'Holy warrior sworn to an oath; armored melee combatant with divine magic.',
    Ranger: 'Wilderness scout who tracks foes and thrives in harsh terrain.',
    Rogue: 'Skilled infiltrator who strikes from the shadows with expertise.',
    Sorcerer: 'Innate arcane caster whose magic flows from a sorcerous origin.',
    Warlock: 'Pact-bound caster with few rechargeable slots and an otherworldly patron.',
    Wizard: 'Scholar of arcane magic who prepares spells from a spellbook.'
};

/** Format ability deltas as "STR +1, CON −1" or "None". */
export function formatAbilityAdjustments(deltas: Partial<Record<AbilityKey, number>>): string {
    const parts: string[] = [];
    for (const key of ABILITY_ORDER) {
        const delta = deltas[key];
        if (delta === undefined || delta === 0) continue;
        const sign = delta > 0 ? '+' : '−';
        parts.push(`${key} ${sign}${Math.abs(delta)}`);
    }
    return parts.length > 0 ? parts.join(', ') : 'None';
}

function formatClassAbilityPriority(charClass: CharacterClass): string {
    return `Ability roll priority: ${classAbilityPriority(charClass).join(', ')}`;
}

function formatStartingFeatures(features: string[]): string | null {
    if (features.length === 0) return null;
    return `Starting features: ${features.join(', ')}`;
}

export function raceCreationTooltip(race: CharacterRace): string {
    const lines: string[] = [RACE_DESCRIPTIONS[race]];

    const allowed = allowedClassesForRace(race);
    if (allowed.length === CHARACTER_CLASSES.length) {
        lines.push('Allowed classes: Any');
    } else {
        lines.push(`Allowed classes: ${allowed.join(', ')}`);
    }

    lines.push(`Ability adjustments: ${formatAbilityAdjustments(RACE_ABILITY_DELTAS[race])}`);

    const features = formatStartingFeatures(raceFeatureNames(race));
    if (features) lines.push(features);

    return lines.join('\n');
}

export function classCreationTooltip(charClass: CharacterClass): string {
    const lines: string[] = [
        CLASS_DESCRIPTIONS[charClass],
        formatClassAbilityPriority(charClass)
    ];

    const features = formatStartingFeatures(classFeatureNames(charClass));
    if (features) lines.push(features);

    return lines.join('\n');
}

export function genderCreationTooltip(gender: CharacterGender): string {
    const pronouns = formatPronounsLabel(gender);
    const lines: string[] = [`Uses ${pronouns} pronouns; affects portrait art.`];

    if (gender === 'Female') {
        lines.push('Ability adjustments: STR −1; +1 DEX or CON (random at creation)');
    } else {
        lines.push('Ability adjustments: None');
    }

    return lines.join('\n');
}
