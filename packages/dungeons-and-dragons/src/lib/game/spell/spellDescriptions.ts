import type { Spell } from '../types';

/** Short in-game summaries for character sheet tooltips (5e-style). */
const BY_ID: Record<string, string> = {
    'armor-of-agathys':
        'Abjuration 1. Self, 1 hour. You gain 5 temporary hit points. While any remain, a creature that hits you in melee takes 5 cold damage.',
    bless:
        'Enchantment 1, concentration up to 1 minute. Up to three creatures within 30 ft add 1d4 to attack rolls and saving throws.',
    'chill-touch':
        'Necromancy cantrip, 120 ft. Ranged spell attack for necrotic damage. Undead targets have disadvantage on the next attack that hits you until your next turn.',
    'cure-wounds':
        'Evocation 1, touch. A creature you touch regains hit points; healing increases at higher spell levels.',
    'eldritch-blast':
        'Evocation cantrip, 120 ft. Ranged spell attack for force damage; number of beams increases at higher levels.',
    entangle:
        'Conjuration 1, concentration up to 1 minute. Plants grasp creatures in a 20 ft square; Strength save or restrained.',
    'fire-bolt':
        'Evocation cantrip, 120 ft. Ranged spell attack for fire damage; damage increases at higher levels.',
    guidance:
        'Divination cantrip, touch, concentration up to 1 minute. One willing creature adds 1d4 to one ability check of its choice before the spell ends.',
    hex:
        'Enchantment 1, concentration up to 1 hour. Curse one creature you can see; you deal extra necrotic damage to it and pick one ability for it to have disadvantage on checks.',
    'healing-word':
        'Evocation 1, bonus action, 60 ft. A creature you can see regains hit points; healing scales with slot level.',
    light:
        'Evocation cantrip, touch. One object sheds bright light (and dim light beyond that) for 1 hour.',
    'magic-missile':
        'Evocation 1, 120 ft. Three darts of force automatically hit; you can split targets. More darts at higher levels.',
    'mage-hand':
        'Conjuration cantrip, 30 ft. Spectral hand can manipulate objects, open containers, pour, stow, or retrieve a carried item within range.',
    'produce-flame':
        'Conjuration cantrip, self. A flame in your hand sheds light; you can make a ranged spell attack to deal fire damage.',
    prestidigitation:
        'Transmutation cantrip. Minor sensory tricks; light/snuff a flame; chill or warm; clean/soil; harmless sensory effect; mark an object; create a trinket for a short time.',
    'sacred-flame':
        'Evocation cantrip, 60 ft. Target makes a Dexterity save or takes radiant damage (ignores cover if it can see you).',
    shillelagh:
        'Transmutation cantrip, bonus action, touch, 1 minute. A club or quarterstaff uses your spellcasting ability for attacks and its damage die becomes a d8.',
    shield:
        'Abjuration 1, reaction. +5 AC (including against the triggering attack) until the start of your next turn.',
    thunderwave:
        'Evocation 1, self (15 ft cube). Creatures in the area take thunder damage; Constitution save or are pushed 10 ft away.',
    'vicious-mockery':
        'Enchantment cantrip, 60 ft. Target makes a Wisdom save or takes psychic damage and has disadvantage on the next attack roll before your next turn.'
};

function slugFromSpellName(name: string): string {
    return name
        .trim()
        .toLowerCase()
        .replace(/'/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
}

/** Tooltip text for a spell on the character sheet. */
export function spellExplanation(spell: Spell): string {
    const byId = BY_ID[spell.id];
    if (byId) return byId;

    const bySlug = BY_ID[slugFromSpellName(spell.name)];
    if (bySlug) return bySlug;

    return 'No short description is available for this spell in the app. Ask your DM for the full rules text.';
}
