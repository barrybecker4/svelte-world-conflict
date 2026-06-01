import type { CharacterClass, CharacterGender, CharacterRace } from './characterOptions';

export interface PlayerSetup {
    characterName: string;
    race: CharacterRace;
    charClass: CharacterClass;
    gender: CharacterGender;
}

export interface Abilities {
    STR: number;
    DEX: number;
    CON: number;
    INT: number;
    WIS: number;
    CHA: number;
}

export interface Item {
    id: string;
    name: string;
    quantity?: number;
    description?: string;
}

export interface Spell {
    id: string;
    name: string;
    level: number;
    prepared?: boolean;
}

export interface SpellSlots {
    byLevel: Record<string, { max: number; used: number }>;
}

export interface CharacterSheet {
    id: string;
    ownerSlot: number;
    name: string;
    class: string;
    race: string;
    gender: string;
    /** Female 1e bonus: DEX or CON received the random +1 (−1 STR applied separately). */
    genderBonusStat?: 'DEX' | 'CON';
    level: number;
    hp: { current: number; max: number };
    ac: number;
    abilities: Abilities;
    savingThrows: string[];
    skills: string[];
    inventory: Item[];
    spells: Spell[];
    spellSlots: SpellSlots;
    languages: string[];
    features: string[];
    conditions: string[];
    xp: number;
    gold: number;
    silver?: number;
    notes: string;
}
