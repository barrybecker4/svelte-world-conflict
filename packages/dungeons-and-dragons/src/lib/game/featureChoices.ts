export const FIGHTING_STYLES = [
    'Archery',
    'Defense',
    'Dueling',
    'Great Weapon Fighting',
    'Protection',
    'Two-Weapon Fighting'
] as const;

export const DRAGON_ANCESTRIES = [
    'Black',
    'Blue',
    'Brass',
    'Bronze',
    'Copper',
    'Gold',
    'Green',
    'Red',
    'Silver',
    'White'
] as const;

export const FAVORED_ENEMIES = [
    'Aberrations',
    'Beasts',
    'Celestials',
    'Constructs',
    'Dragons',
    'Elementals',
    'Fey',
    'Fiends',
    'Giants',
    'Monstrosities',
    'Oozes',
    'Plants',
    'Undead'
] as const;

export const FAVORED_TERRAINS = [
    'Arctic',
    'Coast',
    'Desert',
    'Forest',
    'Grassland',
    'Mountain',
    'Swamp',
    'Underdark'
] as const;

/** Skills rogues commonly take; used when rolling Expertise at level 1. */
export const DIVINE_DOMAINS = [
    'Knowledge',
    'Life',
    'Light',
    'Nature',
    'Tempest',
    'Trickery',
    'War'
] as const;

export const SORCEROUS_ORIGINS = ['Draconic Bloodline', 'Wild Magic'] as const;

export const OTHERWORLDLY_PATRONS = ['The Archfey', 'The Fiend', 'The Great Old One'] as const;

export const ROGUE_EXPERTISE_SKILLS = [
    'Acrobatics',
    'Deception',
    'Insight',
    'Investigation',
    'Perception',
    'Sleight of Hand',
    'Stealth'
] as const;

export type FightingStyle = (typeof FIGHTING_STYLES)[number];

export function pickOne<T>(items: readonly T[], rng: () => number): T {
    const index = Math.floor(rng() * items.length);
    return items[Math.min(index, items.length - 1)]!;
}

export function pickMany<T>(items: readonly T[], count: number, rng: () => number): T[] {
    const pool = [...items];
    const picked: T[] = [];
    for (let i = 0; i < count && pool.length > 0; i++) {
        const idx = Math.floor(rng() * pool.length);
        picked.push(pool.splice(idx, 1)[0]!);
    }
    return picked;
}

export function pickFightingStyle(rng: () => number = Math.random): FightingStyle {
    return pickOne(FIGHTING_STYLES, rng);
}

function classKey(charClass: string): string {
    return charClass.trim().toLowerCase();
}

/** Resolve a starter feature that would otherwise require a player choice. */
export function resolveStarterFeature(
    feat: string,
    opts: { charClass?: string; race?: string },
    rng: () => number = Math.random
): string {
    switch (feat) {
        case 'Fighting Style':
            if (classKey(opts.charClass ?? '') === 'fighter') {
                return `Fighting Style: ${pickFightingStyle(rng)}`;
            }
            return feat;
        case 'Draconic Ancestry':
            if (classKey(opts.race ?? '') === 'dragonborn') {
                return `Draconic Ancestry: ${pickOne(DRAGON_ANCESTRIES, rng)}`;
            }
            return feat;
        case 'Favored Enemy':
            return `Favored Enemy: ${pickOne(FAVORED_ENEMIES, rng)}`;
        case 'Natural Explorer':
            return `Natural Explorer: ${pickOne(FAVORED_TERRAINS, rng)}`;
        case 'Expertise': {
            const skills = pickMany(ROGUE_EXPERTISE_SKILLS, 2, rng);
            return `Expertise: ${skills.join(', ')}`;
        }
        case 'Divine Domain':
            return `Divine Domain: ${pickOne(DIVINE_DOMAINS, rng)}`;
        case 'Sorcerous Origin':
            return `Sorcerous Origin: ${pickOne(SORCEROUS_ORIGINS, rng)}`;
        case 'Otherworldly Patron':
            return `Otherworldly Patron: ${pickOne(OTHERWORLDLY_PATRONS, rng)}`;
        default:
            return feat;
    }
}
