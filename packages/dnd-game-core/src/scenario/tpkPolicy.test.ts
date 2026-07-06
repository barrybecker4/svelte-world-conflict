import { describe, it, expect } from 'vitest';
import { mergeTpkObjectiveIfNeeded } from './tpkPolicy';
import type { GameRecord } from '../types';
import { getScenarioById } from '../scenario/scenarios';

function twoPcGame(hp0: number, hp1: number): GameRecord {
    const sheet = (slot: number, hp: number) => ({
        id: `sheet-${slot}`,
        ownerSlot: slot,
        name: `PC${slot}`,
        class: 'Fighter',
        race: 'Human',
        gender: 'Male' as const,
        level: 1,
        hp: { current: hp, max: 10 },
        ac: 16,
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
    });
    return {
        gameId: 'g1',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 2,
        players: [
            { slotIndex: 0, name: 'A', color: '#f00' },
            { slotIndex: 1, name: 'B', color: '#0f0' }
        ],
        dnd: {
            scenarioId: 'sunless-citadel',
            difficulty: 'hard',
            sheets: { '0': sheet(0, hp0), '1': sheet(1, hp1) },
            log: { compressedSummary: '', recentEvents: [] },
            chatTail: []
        },
        createdAt: Date.now()
    };
}

describe('mergeTpkObjectiveIfNeeded', () => {
    const scenario = getScenarioById('sunless-citadel');

    it('does nothing on easy', () => {
        const game = twoPcGame(0, 0);
        game.dnd.difficulty = 'easy';
        const diff = mergeTpkObjectiveIfNeeded(
            {
                deltas: [
                    { sheetId: '0', hp: { current: 0 } },
                    { sheetId: '1', hp: { current: 0 } }
                ],
                events: []
            },
            game,
            scenario,
            { difficulty: 'easy' }
        );
        expect(diff.objectiveUpdate?.scenarioFailed).toBeUndefined();
    });

    it('sets tpk when all PCs at 0 on hard', () => {
        const game = twoPcGame(5, 5);
        const diff = mergeTpkObjectiveIfNeeded(
            {
                deltas: [
                    { sheetId: '0', hp: { current: 0 } },
                    { sheetId: '1', hp: { current: 0 } }
                ],
                events: []
            },
            game,
            scenario,
            { difficulty: 'hard' }
        );
        expect(diff.objectiveUpdate?.scenarioFailed).toBe(true);
        expect(diff.objectiveUpdate?.failureConditionId).toBe('tpk');
    });

    it('does not set tpk when one PC remains up', () => {
        const game = twoPcGame(5, 5);
        const diff = mergeTpkObjectiveIfNeeded(
            {
                deltas: [
                    { sheetId: '0', hp: { current: 0 } },
                    { sheetId: '1', hp: { current: 3 } }
                ],
                events: []
            },
            game,
            scenario,
            { difficulty: 'medium' }
        );
        expect(diff.objectiveUpdate?.scenarioFailed).toBeUndefined();
    });
});
