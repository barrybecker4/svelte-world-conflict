import { characterPortraitSlug } from './characterPortraits';
import {
    normalizeCharacterClass,
    normalizeCharacterGender,
    normalizeCharacterRace
} from '../characterOptions';

export const PC_VISUAL_ENTITY_PREFIX = 'pc-';

export function pcVisualEntityId(slot: number): string {
    return `${PC_VISUAL_ENTITY_PREFIX}${slot}`;
}

function titleCaseWords(value: string): string {
    return value
        .split(/[\s-]+/)
        .filter(Boolean)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
        .join(' ');
}

function parseSlugParts(slug: string): { race: string; charClass: string; gender: string } | undefined {
    const parts = slug.split('-');
    if (parts.length < 3) return undefined;
    const genderSlug = parts[parts.length - 1]!;
    const classSlug = parts[parts.length - 2]!;
    const raceSlug = parts.slice(0, -2).join('-');
    const gender = normalizeCharacterGender(genderSlug);
    if (!gender) return undefined;
    const race = normalizeCharacterRace(raceSlug.replace(/-/g, ' '));
    const charClass = normalizeCharacterClass(classSlug.replace(/-/g, ' '));
    if (!race || !charClass) return undefined;
    return { race, charClass, gender };
}

export function appearanceForPortraitSlug(slug: string): string {
    const parts = parseSlugParts(slug);
    if (!parts) {
        return (
            'Fantasy adventurer with a fixed face, build, hair, and outfit matching the character sheet ' +
            'portrait; same appearance in every scene.'
        );
    }
    const { race, charClass, gender } = parts;
    return (
        `${gender} ${race.toLowerCase()} ${charClass.toLowerCase()} adventurer in iconic ${charClass.toLowerCase()} ` +
        `gear for a ${race.toLowerCase()}; fixed face, skin tone, hair, body type, and full-body outfit as in the ` +
        'character sheet portrait; never change clothing or silhouette between scenes.'
    );
}

export function appearanceForSheet(race: string, charClass: string, gender: string): string {
    const slug = characterPortraitSlug(race, charClass, gender);
    if (!slug) return appearanceForPortraitSlug('unknown');
    return appearanceForPortraitSlug(slug);
}

export function appearanceLabelForSheet(race: string, charClass: string, gender: string): string {
    const raceLabel = normalizeCharacterRace(race) ?? race;
    const classLabel = normalizeCharacterClass(charClass) ?? charClass;
    const genderLabel = normalizeCharacterGender(gender) ?? gender;
    return `${genderLabel} ${titleCaseWords(raceLabel)} ${titleCaseWords(classLabel)}`;
}
