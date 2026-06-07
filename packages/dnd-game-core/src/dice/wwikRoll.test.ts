import { describe, expect, it } from 'vitest';
import type { CharacterSheet, ChatMessage, GameRecord } from '../types';
import { buildWwikBeatPlan, buildWwikRagQuery } from './wwikRoll';

function stubSheet(overrides: Partial<CharacterSheet> = {}): CharacterSheet {
    return {
        id: '0',
        ownerSlot: 0,
        name: 'Scholar',
        class: 'Wizard',
        race: 'Human',
        gender: 'Male',
        level: 3,
        hp: { current: 10, max: 10 },
        ac: 12,
        abilities: { STR: 8, DEX: 10, CON: 12, INT: 16, WIS: 14, CHA: 10 },
        savingThrows: [],
        skills: ['History', 'Arcana'],
        inventory: [],
        spells: [],
        spellSlots: { byLevel: {} },
        languages: ['Common'],
        features: [],
        conditions: [],
        xp: 0,
        gold: 0,
        notes: '',
        ...overrides
    };
}

function wwikMessage(overrides: Partial<ChatMessage> = {}): ChatMessage {
    return {
        id: 'm1',
        t: 1,
        authorSlot: 0,
        kind: 'ooc',
        text: 'What would I know about the citadel?',
        oocIntent: { type: 'wwik', skill: 'History', topic: 'the citadel' },
        ...overrides
    };
}

describe('buildWwikBeatPlan', () => {
    it('builds a single check roll with difficulty DC and skill modifier', () => {
        const plan = buildWwikBeatPlan({
            userBatch: [wwikMessage()],
            sheet: stubSheet(),
            difficulty: 'medium'
        });
        expect(plan.movement).toEqual({ status: 'none' });
        expect(plan.rolls).toHaveLength(1);
        expect(plan.rolls[0]).toMatchObject({
            id: 'wwik1',
            kind: 'check',
            sheetId: '0',
            ability: 'INT',
            modifier: 5,
            dc: 13,
            label: 'History check (WWIK)'
        });
    });
});

describe('buildWwikRagQuery', () => {
    it('combines skill, topic, bias, and room label', () => {
        const game = {
            dnd: {
                explorationMap: {
                    locations: { hall: { id: 'hall', label: 'Entry Hall' } },
                    connections: [],
                    positions: { '0': 'hall' },
                    exploredBySlot: {}
                }
            }
        } as GameRecord;
        const query = buildWwikRagQuery({
            userBatch: [wwikMessage()],
            game,
            ragBias: 'Rescue the prisoners'
        });
        expect(query).toContain('History');
        expect(query).toContain('the citadel');
        expect(query).toContain('Rescue the prisoners');
        expect(query).toContain('Entry Hall');
    });
});
