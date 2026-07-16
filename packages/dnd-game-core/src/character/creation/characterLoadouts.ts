import type { Item, Spell, SpellSlots } from '../types';
import { resolveStarterFeature } from './featureChoices';

export { FIGHTING_STYLES, pickFightingStyle, type FightingStyle } from './featureChoices';

const ADVENTURING_GEAR: Item[] = [
    { id: 'backpack', name: 'Backpack', quantity: 1 },
    { id: 'bedroll', name: 'Bedroll', quantity: 1 },
    { id: 'rations', name: 'Rations (5 days)', quantity: 1 },
    { id: 'waterskin', name: 'Waterskin', quantity: 1 },
    { id: 'rope', name: 'Hempen rope (50 ft.)', quantity: 1 },
    { id: 'torches', name: 'Torches', quantity: 10 }
];

const CLASS_GEAR: Record<string, Item[]> = {
    barbarian: [
        { id: 'greataxe', name: 'Greataxe', quantity: 1 },
        { id: 'handaxes', name: 'Handaxe', quantity: 2 },
        { id: 'explorer-pack', name: "Explorer's pack", quantity: 1 },
        { id: 'javelins', name: 'Javelin', quantity: 4 }
    ],
    bard: [
        { id: 'rapier', name: 'Rapier', quantity: 1 },
        { id: 'diplomat-pack', name: "Diplomat's pack", quantity: 1 },
        { id: 'lute', name: 'Lute', quantity: 1 },
        { id: 'leather-armor', name: 'Leather armor', quantity: 1 },
        { id: 'dagger', name: 'Dagger', quantity: 1 }
    ],
    cleric: [
        { id: 'mace', name: 'Mace', quantity: 1 },
        { id: 'scale-mail', name: 'Scale mail', quantity: 1 },
        { id: 'light-crossbow', name: 'Light crossbow', quantity: 1 },
        { id: 'bolts', name: 'Crossbow bolts', quantity: 20 },
        { id: 'priest-pack', name: "Priest's pack", quantity: 1 },
        { id: 'shield', name: 'Shield', quantity: 1 },
        { id: 'holy-symbol', name: 'Holy symbol', quantity: 1 }
    ],
    druid: [
        { id: 'wooden-shield', name: 'Wooden shield', quantity: 1 },
        { id: 'scimitar', name: 'Scimitar', quantity: 1 },
        { id: 'leather-armor', name: 'Leather armor', quantity: 1 },
        { id: 'explorer-pack', name: "Explorer's pack", quantity: 1 },
        { id: 'druidic-focus', name: 'Druidic focus', quantity: 1 }
    ],
    fighter: [
        { id: 'chain-mail', name: 'Chain mail', quantity: 1 },
        { id: 'longsword', name: 'Longsword', quantity: 1 },
        { id: 'shield', name: 'Shield', quantity: 1 },
        { id: 'light-crossbow', name: 'Light crossbow', quantity: 1 },
        { id: 'bolts', name: 'Crossbow bolts', quantity: 20 },
        { id: 'dungeoneer-pack', name: "Dungeoneer's pack", quantity: 1 }
    ],
    monk: [
        { id: 'shortsword', name: 'Shortsword', quantity: 1 },
        { id: 'dungeoneer-pack', name: "Dungeoneer's pack", quantity: 1 },
        { id: 'dart', name: 'Dart', quantity: 10 }
    ],
    paladin: [
        { id: 'longsword', name: 'Longsword', quantity: 1 },
        { id: 'shield', name: 'Shield', quantity: 1 },
        { id: 'javelins', name: 'Javelin', quantity: 5 },
        { id: 'priest-pack', name: "Priest's pack", quantity: 1 },
        { id: 'chain-mail', name: 'Chain mail', quantity: 1 },
        { id: 'holy-symbol', name: 'Holy symbol', quantity: 1 }
    ],
    ranger: [
        { id: 'longbow', name: 'Longbow', quantity: 1 },
        { id: 'arrows', name: 'Arrows', quantity: 20 },
        { id: 'shortsword', name: 'Shortsword', quantity: 2 },
        { id: 'leather-armor', name: 'Leather armor', quantity: 1 },
        { id: 'explorer-pack', name: "Explorer's pack", quantity: 1 }
    ],
    rogue: [
        { id: 'rapier', name: 'Rapier', quantity: 1 },
        { id: 'shortbow', name: 'Shortbow', quantity: 1 },
        { id: 'arrows', name: 'Arrows', quantity: 20 },
        { id: 'leather-armor', name: 'Leather armor', quantity: 1 },
        { id: 'dagger', name: 'Dagger', quantity: 2 },
        { id: 'thieves-tools', name: "Thieves' tools", quantity: 1 },
        { id: 'burglar-pack', name: "Burglar's pack", quantity: 1 }
    ],
    sorcerer: [
        { id: 'light-crossbow', name: 'Light crossbow', quantity: 1 },
        { id: 'bolts', name: 'Crossbow bolts', quantity: 20 },
        { id: 'component-pouch', name: 'Component pouch', quantity: 1 },
        { id: 'dungeoneer-pack', name: "Dungeoneer's pack", quantity: 1 },
        { id: 'dagger', name: 'Dagger', quantity: 2 }
    ],
    warlock: [
        { id: 'light-crossbow', name: 'Light crossbow', quantity: 1 },
        { id: 'bolts', name: 'Crossbow bolts', quantity: 20 },
        { id: 'component-pouch', name: 'Component pouch', quantity: 1 },
        { id: 'scholar-pack', name: "Scholar's pack", quantity: 1 },
        { id: 'leather-armor', name: 'Leather armor', quantity: 1 },
        { id: 'dagger', name: 'Dagger', quantity: 2 }
    ],
    wizard: [
        { id: 'quarterstaff', name: 'Quarterstaff', quantity: 1 },
        { id: 'component-pouch', name: 'Component pouch', quantity: 1 },
        { id: 'scholar-pack', name: "Scholar's pack", quantity: 1 },
        { id: 'spellbook', name: 'Spellbook', quantity: 1 },
        { id: 'dagger', name: 'Dagger', quantity: 1 }
    ]
};

const RACE_LANGUAGES: Record<string, string[]> = {
    dragonborn: ['Draconic'],
    dwarf: ['Dwarvish'],
    elf: ['Elvish'],
    gnome: ['Gnomish'],
    'half-elf': ['Elvish'],
    halfling: ['Halfling'],
    'half-orc': ['Orc'],
    human: [],
    tiefling: ['Infernal']
};

const RACE_FEATURES: Record<string, string[]> = {
    dragonborn: ['Draconic Ancestry', 'Breath Weapon'],
    dwarf: ['Darkvision', 'Dwarven Resilience'],
    elf: ['Darkvision', 'Fey Ancestry', 'Trance'],
    gnome: ['Darkvision', 'Gnome Cunning'],
    'half-elf': ['Darkvision', 'Fey Ancestry'],
    halfling: ['Lucky', 'Brave', 'Halfling Nimbleness'],
    'half-orc': ['Darkvision', 'Relentless Endurance', 'Savage Attacks'],
    human: [],
    tiefling: ['Darkvision', 'Hellish Resistance']
};

const CLASS_FEATURES: Record<string, string[]> = {
    barbarian: ['Rage', 'Unarmored Defense'],
    bard: ['Bardic Inspiration', 'Spellcasting'],
    cleric: ['Spellcasting', 'Divine Domain'],
    druid: ['Spellcasting', 'Druidic'],
    fighter: ['Fighting Style', 'Second Wind'],
    monk: ['Martial Arts', 'Unarmored Defense'],
    paladin: ['Divine Sense', 'Lay on Hands'],
    ranger: ['Favored Enemy', 'Natural Explorer'],
    rogue: ['Sneak Attack', 'Expertise', "Thieves' Cant"],
    sorcerer: ['Spellcasting', 'Sorcerous Origin'],
    warlock: ['Pact Magic', 'Otherworldly Patron'],
    wizard: ['Spellcasting', 'Arcane Recovery']
};

const CLASS_SPELLS: Record<string, Spell[]> = {
    bard: [
        { id: 'vicious-mockery', name: 'Vicious Mockery', level: 0 },
        { id: 'prestidigitation', name: 'Prestidigitation', level: 0 },
        { id: 'healing-word', name: 'Healing Word', level: 1 },
        { id: 'thunderwave', name: 'Thunderwave', level: 1 }
    ],
    cleric: [
        { id: 'sacred-flame', name: 'Sacred Flame', level: 0 },
        { id: 'guidance', name: 'Guidance', level: 0 },
        { id: 'bless', name: 'Bless', level: 1 },
        { id: 'cure-wounds', name: 'Cure Wounds', level: 1 }
    ],
    druid: [
        { id: 'produce-flame', name: 'Produce Flame', level: 0 },
        { id: 'shillelagh', name: 'Shillelagh', level: 0 },
        { id: 'entangle', name: 'Entangle', level: 1 },
        { id: 'healing-word', name: 'Healing Word', level: 1 }
    ],
    sorcerer: [
        { id: 'fire-bolt', name: 'Fire Bolt', level: 0 },
        { id: 'light', name: 'Light', level: 0 },
        { id: 'magic-missile', name: 'Magic Missile', level: 1 },
        { id: 'shield', name: 'Shield', level: 1 }
    ],
    warlock: [
        { id: 'eldritch-blast', name: 'Eldritch Blast', level: 0 },
        { id: 'chill-touch', name: 'Chill Touch', level: 0 },
        { id: 'hex', name: 'Hex', level: 1 },
        { id: 'armor-of-agathys', name: 'Armor of Agathys', level: 1 }
    ],
    wizard: [
        { id: 'fire-bolt', name: 'Fire Bolt', level: 0 },
        { id: 'mage-hand', name: 'Mage Hand', level: 0 },
        { id: 'magic-missile', name: 'Magic Missile', level: 1 },
        { id: 'shield', name: 'Shield', level: 1 }
    ]
};

function classKey(charClass: string): string {
    return charClass.trim().toLowerCase();
}

export function startingInventory(charClass: string): Item[] {
    const gear = CLASS_GEAR[classKey(charClass)] ?? CLASS_GEAR.fighter!;
    return [...gear, ...ADVENTURING_GEAR];
}

export function startingLanguages(race: string): string[] {
    const extra = RACE_LANGUAGES[classKey(race)] ?? [];
    return ['Common', ...extra];
}

/** Unresolved race feature names for creation tooltips (no fighting-style / ancestry rolls). */
export function raceFeatureNames(race: string): string[] {
    return [...(RACE_FEATURES[classKey(race)] ?? [])];
}

/** Unresolved class feature names for creation tooltips. */
export function classFeatureNames(charClass: string): string[] {
    return [...(CLASS_FEATURES[classKey(charClass)] ?? [])];
}

export function startingFeatures(charClass: string, race: string, rng: () => number = Math.random): string[] {
    const classFeats = (CLASS_FEATURES[classKey(charClass)] ?? []).map(feat =>
        resolveStarterFeature(feat, { charClass }, rng)
    );
    const raceFeats = (RACE_FEATURES[classKey(race)] ?? []).map(feat => resolveStarterFeature(feat, { race }, rng));
    return [...raceFeats, ...classFeats];
}

export function startingSpells(charClass: string): Spell[] {
    return [...(CLASS_SPELLS[classKey(charClass)] ?? [])];
}

export function startingSpellSlots(charClass: string, level: number): SpellSlots {
    const key = classKey(charClass);
    const byLevel: SpellSlots['byLevel'] = {};

    if (level < 1) return { byLevel };

    if (['bard', 'cleric', 'druid', 'sorcerer', 'wizard'].includes(key)) {
        byLevel['1'] = { max: 2, used: 0 };
    } else if (key === 'warlock') {
        byLevel['1'] = { max: 1, used: 0 };
    }

    return { byLevel };
}
