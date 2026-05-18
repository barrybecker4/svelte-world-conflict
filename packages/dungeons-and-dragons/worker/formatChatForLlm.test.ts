import { describe, it, expect } from 'vitest';
import { formatChatMessageForLlm, formatPlayerTurnsForBookkeeping } from './formatChatForLlm';
import type { CharacterSheet } from '../src/lib/game/types';

const sheets: Record<string, CharacterSheet> = {
    '0': {
        id: 's0',
        ownerSlot: 0,
        name: 'Barry',
        class: 'Druid',
        race: 'Human',
        gender: 'Male',
        level: 1,
        hp: { current: 10, max: 10 },
        ac: 12,
        abilities: { STR: 10, DEX: 10, CON: 10, INT: 10, WIS: 10, CHA: 10 },
        savingThrows: [],
        skills: [],
        inventory: [],
        spells: [],
        spellSlots: { byLevel: {} },
        languages: ['Common'],
        features: [],
        conditions: [],
        xp: 0,
        gold: 0,
        notes: ''
    }
};

describe('formatChatForLlm', () => {
    it('uses character name in chat format', () => {
        const line = formatChatMessageForLlm(
            { authorSlot: 0, kind: 'action', text: 'Bonk the kobolds' },
            sheets
        );
        expect(line).toContain('Barry');
        expect(line).toContain('Druid');
        expect(line).not.toContain('Player 0');
    });

    it('formats bookkeeping turns with character labels', () => {
        const text = formatPlayerTurnsForBookkeeping(
            [{ id: '1', t: 0, authorSlot: 0, kind: 'action', text: 'Attack' }],
            sheets
        );
        expect(text).toContain('Barry');
        expect(text).toContain('Attack');
    });
});
