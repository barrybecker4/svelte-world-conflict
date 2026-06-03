import {
    CHARACTER_GENDERS,
    CHARACTER_RACES,
    normalizeCharacterClass,
    normalizeCharacterGender,
    normalizeCharacterRace,
    type CharacterClass,
    type CharacterGender,
    type CharacterRace
} from '../characterOptions';
import { allowedClassesForRace, isRaceClassAllowed } from '../raceClassRestrictions';

function slugPart(value: string): string {
    return value.trim().toLowerCase().replace(/\s+/g, '-');
}

export function characterPortraitSlug(
    race: string,
    charClass: string,
    gender: string
): string | undefined {
    const normalizedRace = normalizeCharacterRace(race);
    const normalizedClass = normalizeCharacterClass(charClass);
    const normalizedGender = normalizeCharacterGender(gender);
    if (!normalizedRace || !normalizedClass || !normalizedGender) {
        return undefined;
    }
    if (!isRaceClassAllowed(normalizedRace, normalizedClass)) {
        return undefined;
    }
    return `${slugPart(normalizedRace)}-${slugPart(normalizedClass)}-${slugPart(normalizedGender)}`;
}

export function characterPortraitUrls(slug: string): { face: string; full: string } {
    const base = `/characters/${slug}`;
    return {
        face: `${base}/face.webp`,
        full: `${base}/full.webp`
    };
}

export function characterPortraitUrlsFromSheet(
    race: string,
    charClass: string,
    gender: string
): { face: string; full: string } | undefined {
    const slug = characterPortraitSlug(race, charClass, gender);
    if (!slug) return undefined;
    return characterPortraitUrls(slug);
}

export function allCharacterPortraitSlugs(): string[] {
    const slugs: string[] = [];
    for (const race of CHARACTER_RACES) {
        for (const charClass of allowedClassesForRace(race)) {
            for (const gender of CHARACTER_GENDERS) {
                const slug = characterPortraitSlug(race, charClass, gender);
                if (slug) slugs.push(slug);
            }
        }
    }
    return slugs;
}

export type PortraitCombo = {
    race: CharacterRace;
    charClass: CharacterClass;
    gender: CharacterGender;
    slug: string;
};

export function allCharacterPortraitCombos(): PortraitCombo[] {
    const combos: PortraitCombo[] = [];
    for (const race of CHARACTER_RACES) {
        for (const charClass of allowedClassesForRace(race)) {
            for (const gender of CHARACTER_GENDERS) {
                const slug = characterPortraitSlug(race, charClass, gender);
                if (slug) combos.push({ race, charClass, gender, slug });
            }
        }
    }
    return combos;
}
