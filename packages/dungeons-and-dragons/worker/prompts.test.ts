import { describe, it, expect } from 'vitest';
import { buildDmSystemPrompt } from './prompts';
import type { GameRecord } from '../src/lib/game/types';
import { createUnifiedPartyLayout } from '../src/lib/game/partyLayout';

describe('buildDmSystemPrompt', () => {
    it('includes turn fidelity rules', () => {
        const game: GameRecord = {
            gameId: 'dnd-prompt',
            status: 'ACTIVE',
            hostSlotIndex: 0,
            maxPlayers: 2,
            players: [{ slotIndex: 0, name: 'P', color: '#f00' }],
            dnd: {
                scenarioId: 'sunless-citadel',
                sheets: {
                    '0': {
                        id: 's',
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
                },
                log: { compressedSummary: '', recentEvents: [] },
                party: createUnifiedPartyLayout([0]),
                chatTail: []
            },
            createdAt: Date.now()
        };

        const prompt = buildDmSystemPrompt(game, []);
        expect(prompt).toContain('PLAYER TURN(S) lines are authoritative');
        expect(prompt).toContain('Never contradict a turn');
    });
});
