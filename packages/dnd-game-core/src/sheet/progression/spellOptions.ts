import type { Spell } from '../../character/types';

const SPELL_CATALOG: Record<string, Spell[]> = {
    bard: [
        { id: 'vicious-mockery', name: 'Vicious Mockery', level: 0 },
        { id: 'prestidigitation', name: 'Prestidigitation', level: 0 },
        { id: 'healing-word', name: 'Healing Word', level: 1 },
        { id: 'thunderwave', name: 'Thunderwave', level: 1 },
        { id: 'faerie-fire', name: 'Faerie Fire', level: 1 },
        { id: 'disguise-self', name: 'Disguise Self', level: 1 },
        { id: 'detect-magic', name: 'Detect Magic', level: 1 },
        { id: 'charm-person', name: 'Charm Person', level: 1 }
    ],
    cleric: [
        { id: 'sacred-flame', name: 'Sacred Flame', level: 0 },
        { id: 'guidance', name: 'Guidance', level: 0 },
        { id: 'bless', name: 'Bless', level: 1 },
        { id: 'cure-wounds', name: 'Cure Wounds', level: 1 },
        { id: 'shield-of-faith', name: 'Shield of Faith', level: 1 },
        { id: 'healing-word', name: 'Healing Word', level: 1 },
        { id: 'guiding-bolt', name: 'Guiding Bolt', level: 1 },
        { id: 'detect-evil', name: 'Detect Evil and Good', level: 1 }
    ],
    druid: [
        { id: 'produce-flame', name: 'Produce Flame', level: 0 },
        { id: 'shillelagh', name: 'Shillelagh', level: 0 },
        { id: 'entangle', name: 'Entangle', level: 1 },
        { id: 'healing-word', name: 'Healing Word', level: 1 },
        { id: 'faerie-fire', name: 'Faerie Fire', level: 1 },
        { id: 'thunderwave', name: 'Thunderwave', level: 1 },
        { id: 'speak-with-animals', name: 'Speak with Animals', level: 1 },
        { id: 'goodberry', name: 'Goodberry', level: 1 }
    ],
    sorcerer: [
        { id: 'fire-bolt', name: 'Fire Bolt', level: 0 },
        { id: 'light', name: 'Light', level: 0 },
        { id: 'magic-missile', name: 'Magic Missile', level: 1 },
        { id: 'shield', name: 'Shield', level: 1 },
        { id: 'sleep', name: 'Sleep', level: 1 },
        { id: 'burning-hands', name: 'Burning Hands', level: 1 },
        { id: 'chromatic-orb', name: 'Chromatic Orb', level: 1 },
        { id: 'detect-magic', name: 'Detect Magic', level: 1 }
    ],
    warlock: [
        { id: 'eldritch-blast', name: 'Eldritch Blast', level: 0 },
        { id: 'chill-touch', name: 'Chill Touch', level: 0 },
        { id: 'hex', name: 'Hex', level: 1 },
        { id: 'armor-of-agathys', name: 'Armor of Agathys', level: 1 },
        { id: 'witch-bolt', name: 'Witch Bolt', level: 1 },
        { id: 'hellish-rebuke', name: 'Hellish Rebuke', level: 1 },
        { id: 'arms-of-hadar', name: 'Arms of Hadar', level: 1 },
        { id: 'hideous-laughter', name: 'Hideous Laughter', level: 1 }
    ],
    wizard: [
        { id: 'fire-bolt', name: 'Fire Bolt', level: 0 },
        { id: 'mage-hand', name: 'Mage Hand', level: 0 },
        { id: 'magic-missile', name: 'Magic Missile', level: 1 },
        { id: 'shield', name: 'Shield', level: 1 },
        { id: 'sleep', name: 'Sleep', level: 1 },
        { id: 'detect-magic', name: 'Detect Magic', level: 1 },
        { id: 'find-familiar', name: 'Find Familiar', level: 1 },
        { id: 'charm-person', name: 'Charm Person', level: 1 }
    ]
};

function classKey(charClass: string): string {
    return charClass.trim().toLowerCase();
}

export function spellOptionsForClass(charClass: string, maxSpellLevel = 1): Spell[] {
    const spells = SPELL_CATALOG[classKey(charClass)] ?? [];
    return spells.filter((s) => s.level <= maxSpellLevel);
}

export function spellsKnownGainAtLevel(charClass: string, targetLevel: number): number {
    const key = classKey(charClass);
    if (['wizard', 'bard', 'sorcerer'].includes(key)) return targetLevel === 1 ? 0 : 2;
    if (['cleric', 'druid'].includes(key)) return targetLevel === 1 ? 0 : 1;
    if (key === 'warlock') return 1;
    return 0;
}
