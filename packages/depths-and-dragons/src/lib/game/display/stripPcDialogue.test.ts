import { describe, expect, it } from 'vitest';
import { stripPcDialogueFromNarrative } from './stripPcDialogue';
import type { CharacterSheet } from '../types';

const sheets: Record<string, CharacterSheet> = {
    '0': {
        ownerSlot: 0,
        name: 'Barry',
        race: 'Human',
        class: 'Fighter',
        gender: 'Male',
        level: 1,
        xp: 0,
        hp: { current: 10, max: 10 },
        ac: 16,
        abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
        conditions: [],
        inventory: [],
        spells: [],
        features: [],
        gold: 0,
        silver: 0
    },
    '1': {
        ownerSlot: 1,
        name: 'Teresa',
        race: 'Human',
        class: 'Wizard',
        gender: 'Female',
        level: 1,
        xp: 0,
        hp: { current: 8, max: 8 },
        ac: 12,
        abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
        conditions: [],
        inventory: [],
        spells: [],
        features: [],
        gold: 0,
        silver: 0
    }
};

describe('stripPcDialogueFromNarrative', () => {
    it('removes invented PC dialogue while keeping NPC speech', () => {
        const raw =
            'With the orbs stowed away, Teresa turns to Barry and says, "I think we should be careful with these items." Barry nods in agreement, his eyes scanning the area once more before responding, "Aye, let\'s get out of here." The innkeeper calls out, "Rooms are two silver a night."';
        expect(stripPcDialogueFromNarrative(raw, sheets, [0, 1])).toBe(
            'With the orbs stowed away, Teresa turns to Barry. Barry nods in agreement, his eyes scanning the area once more. The innkeeper calls out, "Rooms are two silver a night."'
        );
    });

    it('leaves narration unchanged when PCs have no quoted speech', () => {
        const raw = 'Teresa pockets the orb. Barry keeps watch at the door.';
        expect(stripPcDialogueFromNarrative(raw, sheets, [0, 1])).toBe(raw);
    });

    it('removes follow-up quoted speech after a PC-led sentence', () => {
        const raw =
            'Barry clears his throat, breaking the silence. "Cleric, what have you got your eye on? Something does not feel right."';
        expect(stripPcDialogueFromNarrative(raw, sheets, [0, 1])).toBe(
            'Barry clears his throat, breaking the silence.'
        );
    });
});
