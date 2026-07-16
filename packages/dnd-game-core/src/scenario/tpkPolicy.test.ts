import { describe, it, expect } from 'vitest';
import { mergeTpkObjectiveIfNeeded, stripUnauthorizedScenarioFailure } from './tpkPolicy';
import type { GameRecord } from '../types';
import { getScenarioById } from '../scenario/scenarios';
import type { PlayerBeatPlan } from '../turn/plan/playerBeatPlan';
import type { ResolvedRoll } from '../dice/resolveRolls';

function makeSheet(slot: number, hp: number) {
    return {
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
    };
}

function twoPcGame(hp0: number, hp1: number): GameRecord {
    const sheet = makeSheet;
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

function fourPcGame(hps: [number, number, number, number]): GameRecord {
    return {
        gameId: 'g1',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 4,
        players: [
            { slotIndex: 0, name: 'Fifi', color: '#f00' },
            { slotIndex: 1, name: 'Arin', color: '#0f0' },
            { slotIndex: 2, name: 'Lyra', color: '#00f' },
            { slotIndex: 3, name: 'Kael', color: '#ff0' }
        ],
        dnd: {
            scenarioId: 'sunless-citadel',
            difficulty: 'hard',
            sheets: {
                '0': makeSheet(0, hps[0]),
                '1': makeSheet(1, hps[1]),
                '2': makeSheet(2, hps[2]),
                '3': makeSheet(3, hps[3])
            },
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

    it('sets tpk when all PCs at 0 from authoritative damage on hard', () => {
        const game = twoPcGame(5, 5);
        const beatPlan: PlayerBeatPlan = {
            movement: { status: 'none' },
            rolls: [
                { id: 'a0', kind: 'attack', label: 'orc', vsAc: 16, modifier: 5 },
                { id: 'd0', kind: 'damage', label: 'orc dmg', sheetId: '0', expression: '1d8', onlyIfRollId: 'a0' },
                { id: 'a1', kind: 'attack', label: 'orc', vsAc: 16, modifier: 5 },
                { id: 'd1', kind: 'damage', label: 'orc dmg', sheetId: '1', expression: '1d8', onlyIfRollId: 'a1' }
            ]
        };
        const resolvedRolls: ResolvedRoll[] = [
            { id: 'a0', kind: 'attack', label: 'orc', total: 20, hit: true, natural: 15, modifier: 5 },
            { id: 'd0', kind: 'damage', label: 'orc dmg', total: 8, expression: '1d8', modifier: 0 },
            { id: 'a1', kind: 'attack', label: 'orc', total: 20, hit: true, natural: 15, modifier: 5 },
            { id: 'd1', kind: 'damage', label: 'orc dmg', total: 8, expression: '1d8', modifier: 0 }
        ];
        const diff = mergeTpkObjectiveIfNeeded(
            { deltas: [], events: [] },
            game,
            scenario,
            {
                difficulty: 'hard',
                hpAtTurnStart: { '0': 5, '1': 5 },
                beatPlan,
                resolvedRolls
            }
        );
        expect(diff.objectiveUpdate?.scenarioFailed).toBe(true);
        expect(diff.objectiveUpdate?.failureConditionId).toBe('tpk');
    });

    it('does not set tpk from hallucinated hp deltas when PCs are still up', () => {
        const game = twoPcGame(8, 8);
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
            { difficulty: 'hard', hpAtTurnStart: { '0': 8, '1': 8 } }
        );
        expect(diff.objectiveUpdate?.scenarioFailed).toBeUndefined();
    });

    it('does not set tpk when one PC remains up', () => {
        const game = twoPcGame(5, 5);
        const beatPlan: PlayerBeatPlan = {
            movement: { status: 'none' },
            rolls: [
                { id: 'a0', kind: 'attack', label: 'orc', vsAc: 16, modifier: 5 },
                { id: 'd0', kind: 'damage', label: 'orc dmg', sheetId: '0', expression: '1d8', onlyIfRollId: 'a0' }
            ]
        };
        const resolvedRolls: ResolvedRoll[] = [
            { id: 'a0', kind: 'attack', label: 'orc', total: 20, hit: true, natural: 15, modifier: 5 },
            { id: 'd0', kind: 'damage', label: 'orc dmg', total: 8, expression: '1d8', modifier: 0 }
        ];
        const diff = mergeTpkObjectiveIfNeeded(
            { deltas: [], events: [] },
            game,
            scenario,
            {
                difficulty: 'medium',
                hpAtTurnStart: { '0': 5, '1': 5 },
                beatPlan,
                resolvedRolls
            }
        );
        expect(diff.objectiveUpdate?.scenarioFailed).toBeUndefined();
    });
});

describe('stripUnauthorizedScenarioFailure', () => {
    it('strips hallucinated tpk after killing enemies while PCs still have HP', () => {
        const game = twoPcGame(10, 10);
        game.dnd.difficulty = 'easy';
        const { diff, stripped } = stripUnauthorizedScenarioFailure(
            {
                deltas: [
                    { sheetId: '0', hp: { current: 0 } },
                    { sheetId: '1', hp: { current: 0 } }
                ],
                events: [],
                objectiveUpdate: { scenarioFailed: true, failureConditionId: 'tpk' },
                mapUpdate: {
                    entityStates: [
                        { entityId: 'orc-0', state: 'defeated' },
                        { entityId: 'orc-1', state: 'defeated' }
                    ]
                }
            },
            game,
            { difficulty: 'easy', hpAtTurnStart: { '0': 10, '1': 10 } }
        );
        expect(stripped).toBe(true);
        expect(diff.objectiveUpdate?.scenarioFailed).toBeUndefined();
        expect(diff.mapUpdate?.entityStates).toHaveLength(2);
    });

    it('keeps tpk when authoritative damage drops every PC to 0 on hard', () => {
        const game = twoPcGame(3, 3);
        const beatPlan: PlayerBeatPlan = {
            movement: { status: 'none' },
            rolls: [
                { id: 'a0', kind: 'attack', label: 'orc', vsAc: 16, modifier: 5 },
                { id: 'd0', kind: 'damage', label: 'orc dmg', sheetId: '0', expression: '1d8', onlyIfRollId: 'a0' },
                { id: 'a1', kind: 'attack', label: 'orc', vsAc: 16, modifier: 5 },
                { id: 'd1', kind: 'damage', label: 'orc dmg', sheetId: '1', expression: '1d8', onlyIfRollId: 'a1' }
            ]
        };
        const resolvedRolls: ResolvedRoll[] = [
            { id: 'a0', kind: 'attack', label: 'orc', total: 20, hit: true, natural: 15, modifier: 5 },
            { id: 'd0', kind: 'damage', label: 'orc dmg', total: 5, expression: '1d8', modifier: 0 },
            { id: 'a1', kind: 'attack', label: 'orc', total: 20, hit: true, natural: 15, modifier: 5 },
            { id: 'd1', kind: 'damage', label: 'orc dmg', total: 5, expression: '1d8', modifier: 0 }
        ];
        const { diff, stripped } = stripUnauthorizedScenarioFailure(
            {
                deltas: [],
                events: [],
                objectiveUpdate: { scenarioFailed: true, failureConditionId: 'tpk' }
            },
            game,
            {
                difficulty: 'hard',
                hpAtTurnStart: { '0': 3, '1': 3 },
                beatPlan,
                resolvedRolls
            }
        );
        expect(stripped).toBe(false);
        expect(diff.objectiveUpdate?.scenarioFailed).toBe(true);
    });

    it('allows non-tpk failure conditions when no PC is down', () => {
        const game = twoPcGame(10, 10);
        const { diff, stripped } = stripUnauthorizedScenarioFailure(
            {
                deltas: [],
                events: [],
                objectiveUpdate: { scenarioFailed: true, failureConditionId: 'abandon-citadel' }
            },
            game,
            { difficulty: 'hard', hpAtTurnStart: { '0': 10, '1': 10 } }
        );
        expect(stripped).toBe(false);
        expect(diff.objectiveUpdate?.failureConditionId).toBe('abandon-citadel');
    });

    it('strips tpk when one of four PCs is at 0 HP but three survive (partial death)', () => {
        const game = fourPcGame([0, 8, 7, 9]);
        const { diff, stripped } = stripUnauthorizedScenarioFailure(
            {
                deltas: [],
                events: [],
                objectiveUpdate: { scenarioFailed: true, failureConditionId: 'tpk' }
            },
            game,
            { difficulty: 'hard', hpAtTurnStart: { '0': 0, '1': 8, '2': 7, '3': 9 } }
        );
        expect(stripped).toBe(true);
        expect(diff.objectiveUpdate?.scenarioFailed).toBeUndefined();
    });

    it('strips scenarioFailed for a single non-combat PC death reported only via sheet-sync deltas (drowning)', () => {
        // Fifi drowns — not a tracked combat damage roll, only a sheet-sync hp delta.
        const game = fourPcGame([10, 8, 7, 9]);
        const { diff, stripped } = stripUnauthorizedScenarioFailure(
            {
                deltas: [{ sheetId: '0', hp: { current: 0 } }],
                events: [],
                objectiveUpdate: { scenarioFailed: true, failureConditionId: 'tpk' }
            },
            game,
            { difficulty: 'hard', hpAtTurnStart: { '0': 10, '1': 8, '2': 7, '3': 9 } }
        );
        expect(stripped).toBe(true);
        expect(diff.objectiveUpdate?.scenarioFailed).toBeUndefined();
    });

    it('strips a non-tpk failure id when a single PC is reported down via sheet-sync deltas', () => {
        const game = fourPcGame([10, 8, 7, 9]);
        const { diff, stripped } = stripUnauthorizedScenarioFailure(
            {
                deltas: [{ sheetId: '0', hp: { current: 0 } }],
                events: [],
                objectiveUpdate: { scenarioFailed: true, failureConditionId: 'abandon-citadel' }
            },
            game,
            { difficulty: 'hard', hpAtTurnStart: { '0': 10, '1': 8, '2': 7, '3': 9 } }
        );
        expect(stripped).toBe(true);
        expect(diff.objectiveUpdate?.scenarioFailed).toBeUndefined();
    });

    it('keeps true TPK on hard when all four PCs are at 0 from authoritative combat damage', () => {
        const game = fourPcGame([5, 5, 5, 5]);
        const beatPlan: PlayerBeatPlan = {
            movement: { status: 'none' },
            rolls: [0, 1, 2, 3].flatMap(slot => [
                { id: `a${slot}`, kind: 'attack' as const, label: 'orc', vsAc: 16, modifier: 5 },
                {
                    id: `d${slot}`,
                    kind: 'damage' as const,
                    label: 'orc dmg',
                    sheetId: String(slot),
                    expression: '1d8',
                    onlyIfRollId: `a${slot}`
                }
            ])
        };
        const resolvedRolls: ResolvedRoll[] = [0, 1, 2, 3].flatMap(slot => [
            { id: `a${slot}`, kind: 'attack' as const, label: 'orc', total: 20, hit: true, natural: 15, modifier: 5 },
            { id: `d${slot}`, kind: 'damage' as const, label: 'orc dmg', total: 8, expression: '1d8', modifier: 0 }
        ]);
        const { diff, stripped } = stripUnauthorizedScenarioFailure(
            {
                deltas: [],
                events: [],
                objectiveUpdate: { scenarioFailed: true, failureConditionId: 'tpk' }
            },
            game,
            {
                difficulty: 'hard',
                hpAtTurnStart: { '0': 5, '1': 5, '2': 5, '3': 5 },
                beatPlan,
                resolvedRolls
            }
        );
        expect(stripped).toBe(false);
        expect(diff.objectiveUpdate?.scenarioFailed).toBe(true);
    });
});
