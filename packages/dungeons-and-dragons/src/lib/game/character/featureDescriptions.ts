/** Short in-game summaries for character sheet feature and language tooltips (5e-style). */
const BY_SLUG: Record<string, string> = {
    'arcane-recovery':
        'Wizard 1. Once per day on a short rest, recover spell slots with combined level no greater than half your wizard level (rounded up).',
    'bardic-inspiration':
        'Bard 1. Bonus action: one creature within 60 ft gains a d6 to add to one attack roll, ability check, or saving throw within 10 minutes.',
    'brave': 'Halfling. Advantage on saving throws against being frightened.',
    'breath-weapon':
        'Dragonborn. Action: exhale destructive energy in a line or cone (DC 8 + Con modifier + proficiency). Damage type matches your draconic ancestry. Recharges after a short or long rest.',
    'darkvision':
        'See in dim light within 60 ft as if bright light, and in darkness as if dim light (you cannot discern color in darkness).',
    'divine-sense':
        'Paladin 1. Action to detect strong evil, good, undead, fiends, or celestials within 60 ft. Uses per long rest equal to 1 + your Charisma modifier.',
    draconic: 'Racial language of dragons; often used in arcane writing and ancient lore.',
    druidic:
        'Druid 1. Secret language of druids; you can leave hidden messages others cannot decipher without magic.',
    dwarvish: 'Racial language of dwarves; written in runic script.',
    'dwarven-resilience': 'Dwarf. Advantage on saving throws against poison; resistance to poison damage.',
    elvish: 'Racial language of elves; written in flowing Elvish script.',
    'fey-ancestry':
        'Elf / half-elf. Advantage on saves against being charmed; magic cannot put you to sleep.',
    'fighting-style-archery':
        'Fighter 1. +2 bonus to attack rolls you make with ranged weapons.',
    'fighting-style-defense':
        'Fighter 1. While wearing armor, +1 bonus to AC.',
    'fighting-style-dueling':
        'Fighter 1. +2 bonus to damage rolls with a one-handed melee weapon when you are not wielding another weapon.',
    'fighting-style-great-weapon-fighting':
        'Fighter 1. When you roll 1 or 2 on a damage die for a melee attack with a two-handed or versatile weapon used two-handed, you can reroll the die and must use the new roll.',
    'fighting-style-protection':
        'Fighter 1. When a creature you can see attacks a target other than you within 5 ft, you can use your reaction to impose disadvantage on the attack (you must be wielding a shield).',
    'fighting-style-two-weapon-fighting':
        'Fighter 1. When you engage in two-weapon fighting, you can add your ability modifier to the damage of the second attack.',
    gnomish: 'Racial language of gnomes.',
    'gnome-cunning': 'Gnome. Advantage on Intelligence, Wisdom, and Charisma saving throws against magic.',
    'halfling-nimbleness': 'Halfling. You can move through the space of any creature that is larger than you.',
    halfling: 'Racial language of halflings.',
    'hellish-resistance': 'Tiefling. Resistance to fire damage.',
    infernal: 'Racial language of devils; precise and formal, used in infernal contracts and magic.',
    'lay-on-hands':
        'Paladin 1. You have a pool of healing power equal to 5 × your paladin level; spend points to restore hit points or cure disease/poison.',
    lucky: 'Halfling. When you roll a 1 on an attack roll, ability check, or saving throw, you can reroll and must use the new roll.',
    'martial-arts':
        'Monk 1. While unarmored, use Dexterity for unarmed strikes and monk weapons; bonus unarmed strike after attacking; unarmed damage is a d4.',
    orc: 'Racial language of orcs.',
    'pact-magic':
        'Warlock. Few spell slots that recharge on a short rest; cantrips and spells from your pact and invocations.',
    rage: 'Barbarian 1. Bonus action to rage: bonus melee damage with Strength weapons, resistance to bludgeoning/piercing/slashing. Limited rages per long rest.',
    'relentless-endurance':
        'Half-orc. When reduced to 0 hit points but not killed outright, drop to 1 hit point instead (once per long rest).',
    'savage-attacks': 'Half-orc. When you score a critical hit with a melee weapon, roll one additional weapon damage die.',
    'second-wind': 'Fighter 1. Bonus action once per short rest to regain 1d10 + your fighter level in hit points.',
    'sneak-attack':
        'Rogue 1. Once per turn, deal extra damage when you hit with a finesse or ranged weapon and have advantage, or an ally is within 5 ft of the target (and you have no disadvantage).',
    spellcasting:
        'You cast spells from your class list using spell slots (or pact magic for warlocks) according to your class level.',
    'thieves-cant':
        'Rogue 1. Secret dialect, jargon, and symbols used by rogues to pass hidden messages.',
    trance: 'Elf. You need only 4 hours of trance instead of 8 hours of sleep to gain the benefits of a long rest.',
    'unarmored-defense':
        'Without armor, your AC equals 10 + Dexterity modifier + Constitution modifier (barbarian) or Wisdom modifier (monk).'
};

const DRAGON_ANCESTRY: Record<string, { damage: string; shape: string }> = {
    Black: { damage: 'acid', shape: '5×30 ft line' },
    Blue: { damage: 'lightning', shape: '5×30 ft line' },
    Brass: { damage: 'fire', shape: '5×30 ft line' },
    Bronze: { damage: 'lightning', shape: '5×30 ft line' },
    Copper: { damage: 'acid', shape: '5×30 ft line' },
    Gold: { damage: 'fire', shape: '15 ft cone' },
    Green: { damage: 'poison', shape: '15 ft cone' },
    Red: { damage: 'fire', shape: '15 ft cone' },
    Silver: { damage: 'cold', shape: '15 ft cone' },
    White: { damage: 'cold', shape: '15 ft cone' }
};

const FALLBACK =
    'No short description is available for this feature in the app. Ask your DM for the full rules text.';

function slugFromName(name: string): string {
    return name
        .trim()
        .toLowerCase()
        .replace(/'/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
}

function parseFeatureName(name: string): { base: string; variant: string } | null {
    const colon = name.indexOf(':');
    if (colon === -1) return null;
    const base = name.slice(0, colon).trim();
    const variant = name.slice(colon + 1).trim();
    if (!base || !variant) return null;
    return { base, variant };
}

function formatList(items: string[]): string {
    if (items.length <= 1) return items[0] ?? '';
    if (items.length === 2) return `${items[0]} and ${items[1]}`;
    return `${items.slice(0, -1).join(', ')}, and ${items[items.length - 1]}`;
}

function explainResolvedFeature(base: string, variant: string): string | null {
    const combinedSlug = `${slugFromName(base)}-${slugFromName(variant)}`;
    if (BY_SLUG[combinedSlug]) return BY_SLUG[combinedSlug];

    switch (base) {
        case 'Draconic Ancestry': {
            const info = DRAGON_ANCESTRY[variant];
            if (!info) return null;
            return `Dragonborn. Resistance to ${info.damage} damage. Breath weapon: ${info.shape}, ${info.damage} damage (recharges after a short or long rest).`;
        }
        case 'Favored Enemy':
            return `Ranger 1. Advantage on Survival checks to track ${variant.toLowerCase()} and on Intelligence checks to recall lore about them.`;
        case 'Natural Explorer':
            return `Ranger 1. In ${variant.toLowerCase()} terrain: ignore difficult terrain, improved foraging, and alert to threats while traveling.`;
        case 'Expertise': {
            const skills = variant.split(',').map((s) => s.trim()).filter(Boolean);
            if (skills.length === 0) return null;
            return `Rogue 1. Double your proficiency bonus on ${formatList(skills)}.`;
        }
        case 'Divine Domain':
            return `Cleric 1. ${variant} domain grants domain spells and features as you level.`;
        case 'Sorcerous Origin':
            return `Sorcerer 1. ${variant} grants origin features and magic as you level.`;
        case 'Otherworldly Patron':
            return `Warlock 1. ${variant} grants your pact magic and patron features as you level.`;
        default:
            return null;
    }
}

/** Tooltip text for a racial/class feature or language on the character sheet. */
export function featureExplanation(name: string): string {
    const slug = slugFromName(name);
    const direct = BY_SLUG[slug];
    if (direct) return direct;

    const parsed = parseFeatureName(name);
    if (parsed) {
        const resolved = explainResolvedFeature(parsed.base, parsed.variant);
        if (resolved) return resolved;
    }

    return FALLBACK;
}

export function hasFeatureExplanation(name: string): boolean {
    if (slugFromName(name) in BY_SLUG) return true;
    const parsed = parseFeatureName(name);
    if (parsed && explainResolvedFeature(parsed.base, parsed.variant)) return true;
    return false;
}
