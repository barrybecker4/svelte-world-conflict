import { describe, it, expect } from 'vitest';
import type { ChatMessage, GameRecord } from '../../types';
import { createStarterSheet } from '../../lifecycle/phases';
import { createUnifiedPartyLayout } from '../../party/partyLayout';
import {
    ensureCampaignLevelsState,
    ensureLevelGenerated,
    projectActiveBlueprintMap
} from '../../level/levelState';
import { validateBeatPlan } from './beatPlanValidation';
import type { PlayerBeatPlan } from '../plan/playerBeatPlan';

function entryChamberGame(): GameRecord {
    const game: GameRecord = {
        gameId: 'beat-plan-val',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 4,
        players: [],
        createdAt: Date.now(),
        dnd: {
            scenarioId: 'sunless-citadel',
            sheets: { '0': createStarterSheet(0, 'Bar', 'Rogue', 'Human') },
            log: { compressedSummary: '', recentEvents: [] },
            chatTail: []
        }
    };
    const scenario = {
        id: 'sunless-citadel',
        useBlueprintLevels: true,
        startingLevelId: 'ravine_approach'
    } as import('../types').Scenario;
    ensureCampaignLevelsState(game, scenario, [0], 'a');
    game.dnd.campaignLevels!.activeLevelId = 'citadel_l1';
    ensureLevelGenerated(game, scenario, 'citadel_l1', [0], undefined, 'a');
    projectActiveBlueprintMap(game, [0], { '0': 'entry-chamber' });
    return game;
}

function descentStairsGame(): GameRecord {
    const game = entryChamberGame();
    const scenario = {
        id: 'sunless-citadel',
        useBlueprintLevels: true,
        startingLevelId: 'ravine_approach'
    } as import('../types').Scenario;
    ensureLevelGenerated(game, scenario, 'citadel_l2', [0], undefined, 'a');
    projectActiveBlueprintMap(game, [0], { '0': 'descent-stairs' });
    return game;
}

function gameWithActiveOrcs(): GameRecord {
    const game = entryChamberGame();
    const levelState = game.dnd.campaignLevels!.levelsById[game.dnd.campaignLevels!.activeLevelId]!;
    for (let i = 0; i < 4; i++) {
        const id = `orc-${i}`;
        levelState.blueprint.entities.push({
            id,
            kind: 'monster',
            roomId: 'entry-chamber',
            label: 'Orc',
            count: 1,
            entityId: 'orc'
        });
        levelState.revealState.entityStates[id] = 'active';
    }
    return game;
}

describe('validateBeatPlan', () => {
    it('warns when beat plan compass movement conflicts with client levelTransition', () => {
        const game = descentStairsGame();
        const plan: PlayerBeatPlan = {
            movement: { destinationRoomId: 'entry-chamber' },
            rolls: []
        };
        const userBatch: ChatMessage[] = [
            {
                id: '1',
                t: 1,
                authorSlot: 0,
                kind: 'action',
                text: 'descend the staircase',
                movementIntent: {
                    levelTransition: {
                        kind: 'descend',
                        toLevelId: 'citadel_l2',
                        toRoomId: 'chasm-landing'
                    }
                }
            }
        ];
        const warnings = validateBeatPlan(game, plan, 0, { userBatch });
        expect(warnings.some((w) => w.code === 'movement_conflicts_with_level_transition')).toBe(true);
    });

    it('warns when check rolls are planned with blocked doors but no doorStates', () => {
        const game = entryChamberGame();
        const plan: PlayerBeatPlan = {
            movement: { status: 'none' },
            rolls: [
                {
                    id: 'r1',
                    label: 'Dexterity (Thieves Tools) to open west door',
                    kind: 'check',
                    sheetId: '0',
                    dc: 15
                }
            ]
        };
        const warnings = validateBeatPlan(game, plan, 0);
        expect(warnings.some((w) => w.code === 'door_states_missing_with_checks_and_blocked_exits')).toBe(
            true
        );
        expect(warnings[0]!.message).toContain('entry-chamber');
        expect(warnings[0]!.message).toContain('trapped-corridor');
    });

    it('does not warn when doorStates are present', () => {
        const game = entryChamberGame();
        const plan: PlayerBeatPlan = {
            movement: { status: 'none' },
            rolls: [{ id: 'r1', label: 'check', kind: 'check', sheetId: '0' }],
            doorStates: [{ from: 'entry-chamber', to: 'trapped-corridor', open: true }]
        };
        expect(validateBeatPlan(game, plan, 0)).toEqual([]);
    });

    it('does not warn for attack rolls alone', () => {
        const game = entryChamberGame();
        const plan: PlayerBeatPlan = {
            movement: { status: 'none' },
            rolls: [{ id: 'r1', label: 'Attack', kind: 'attack', sheetId: '0', vsAc: 13 }]
        };
        expect(validateBeatPlan(game, plan, 0)).toEqual([]);
    });

    it('warns when blocked exits remain and beat plan has no doorStates or movement', () => {
        const game = entryChamberGame();
        const plan: PlayerBeatPlan = {
            movement: { status: 'none' },
            rolls: []
        };
        const warnings = validateBeatPlan(game, plan, 0);
        expect(warnings.some((w) => w.code === 'door_states_missing_with_blocked_exits')).toBe(true);
    });

    it('does not warn when movement steps will auto-open closed doors', () => {
        const game = entryChamberGame();
        const plan: PlayerBeatPlan = {
            movement: { steps: ['w'] },
            rolls: []
        };
        expect(validateBeatPlan(game, plan, 0)).toEqual([]);
    });

    it('warns when movement uses wrong compass with blocked doors and no doorStates', () => {
        const game = entryChamberGame();
        const plan: PlayerBeatPlan = {
            movement: { steps: ['n'] },
            rolls: []
        };
        const warnings = validateBeatPlan(game, plan, 0);
        expect(warnings.some((w) => w.code === 'door_states_missing_with_movement')).toBe(true);
    });

    it('warns on medium when PC attacks with active monsters but no enemy attacks', () => {
        const game = gameWithActiveOrcs();
        const plan: PlayerBeatPlan = {
            movement: { status: 'none' },
            rolls: [
                { id: 'a1', label: 'Sword', kind: 'attack', sheetId: '0', vsAc: 13 },
                { id: 'd1', label: 'Damage', kind: 'damage', expression: '1d8+3', onlyIfRollId: 'a1' }
            ]
        };
        const warnings = validateBeatPlan(game, plan, 0, { difficulty: 'medium' });
        expect(warnings.some((w) => w.code === 'enemy_attacks_missing_in_combat')).toBe(true);
    });

    it('warns on hard when passive PC with active monsters plans no rolls', () => {
        const game = gameWithActiveOrcs();
        const plan: PlayerBeatPlan = {
            movement: { status: 'none' },
            rolls: []
        };
        const warnings = validateBeatPlan(game, plan, 0, { difficulty: 'hard' });
        expect(warnings.some((w) => w.code === 'enemy_attacks_missing_in_combat')).toBe(true);
    });

    it('does not warn on medium when fleeing to another room', () => {
        const game = gameWithActiveOrcs();
        const plan: PlayerBeatPlan = {
            movement: { destinationRoomId: 'trapped-corridor' },
            rolls: []
        };
        const warnings = validateBeatPlan(game, plan, 0, { difficulty: 'medium' });
        expect(warnings.some((w) => w.code === 'enemy_attacks_missing_in_combat')).toBe(false);
    });

    it('warns when defeatedEntities are planned without PC attacks', () => {
        const game = gameWithActiveOrcs();
        const plan: PlayerBeatPlan = {
            movement: { status: 'none' },
            rolls: [],
            defeatedEntities: ['orc-0']
        };
        const warnings = validateBeatPlan(game, plan, 0, { difficulty: 'hard' });
        expect(warnings.some((w) => w.code === 'defeats_without_pc_attacks')).toBe(true);
    });

    it('does not warn on medium when one enemy attack pair is planned with two hostiles', () => {
        const game = gameWithActiveOrcs();
        const levelState = game.dnd.campaignLevels!.levelsById[game.dnd.campaignLevels!.activeLevelId]!;
        levelState.revealState.entityStates['orc-2'] = 'defeated';
        levelState.revealState.entityStates['orc-3'] = 'defeated';
        const plan: PlayerBeatPlan = {
            movement: { status: 'none' },
            rolls: [
                { id: 'e1', label: 'Orc club', kind: 'attack', modifier: 0, vsAc: 15 },
                {
                    id: 'e1d',
                    label: 'Orc damage',
                    kind: 'damage',
                    expression: '1d8+3',
                    sheetId: '0',
                    onlyIfRollId: 'e1'
                }
            ]
        };
        const warnings = validateBeatPlan(game, plan, 0, { difficulty: 'medium' });
        expect(warnings.some((w) => w.code === 'enemy_attacks_missing_in_combat')).toBe(false);
    });

    it('does not warn on medium combat when enemy attack+damage pairs are planned', () => {
        const game = gameWithActiveOrcs();
        const plan: PlayerBeatPlan = {
            movement: { status: 'none' },
            rolls: [
                { id: 'a1', label: 'Unarmed', kind: 'attack', sheetId: '0', modifier: -2, vsAc: 13 },
                { id: 'd1', label: 'Damage', kind: 'damage', expression: '1d4', onlyIfRollId: 'a1' },
                { id: 'e1', label: 'Orc club', kind: 'attack', modifier: 0, vsAc: 15 },
                {
                    id: 'e1d',
                    label: 'Orc damage',
                    kind: 'damage',
                    expression: '1d8+3',
                    sheetId: '0',
                    onlyIfRollId: 'e1'
                },
                { id: 'e2', label: 'Orc javelin', kind: 'attack', modifier: 0, vsAc: 15 },
                {
                    id: 'e2d',
                    label: 'Orc damage 2',
                    kind: 'damage',
                    expression: '1d6+3',
                    sheetId: '0',
                    onlyIfRollId: 'e2'
                }
            ]
        };
        const warnings = validateBeatPlan(game, plan, 0, { difficulty: 'medium' });
        expect(warnings.some((w) => w.code === 'enemy_attacks_missing_in_combat')).toBe(false);
    });

    it('warns when multiple players attack same encounter but beat plan splits per PC', () => {
        const game = entryChamberGame();
        game.dnd.sheets['1'] = createStarterSheet(1, 'Fifi', 'Sorcerer', 'Human');
        game.dnd.party = createUnifiedPartyLayout([0, 1]);
        const plan: PlayerBeatPlan = {
            movement: { status: 'none' },
            rolls: [],
            partyLayout: {
                split: {
                    groups: [
                        { sheetIds: ['0'], actionText: 'shoot the goblins with arrows' },
                        { sheetIds: ['1'], actionText: 'breath fire on them' }
                    ]
                }
            }
        };
        const userBatch: ChatMessage[] = [
            {
                id: 'bari',
                t: 1,
                authorSlot: 0,
                kind: 'action',
                text: 'shoot the goblins with arrows',
                threadId: 'main'
            },
            {
                id: 'fifi',
                t: 2,
                authorSlot: 1,
                kind: 'action',
                text: 'breath fire on them',
                threadId: 'main'
            }
        ];
        const warnings = validateBeatPlan(game, plan, 0, { userBatch });
        expect(warnings.some((w) => w.code === 'party_split_cooperative_combat')).toBe(true);
    });

    it('warns when mass defeatedEntities outpace planned rolls on medium', () => {
        const game = gameWithActiveOrcs();
        const plan: PlayerBeatPlan = {
            movement: { status: 'none' },
            rolls: [
                { id: 'a1', label: 'Attack', kind: 'attack', sheetId: '0', vsAc: 13 },
                { id: 'e1', label: 'Orc club', kind: 'attack', modifier: 0, vsAc: 15 },
                {
                    id: 'e1d',
                    label: 'Orc damage',
                    kind: 'damage',
                    expression: '1d8+3',
                    sheetId: '0',
                    onlyIfRollId: 'e1'
                }
            ],
            defeatedEntities: ['orc-0', 'orc-1', 'orc-2', 'orc-3']
        };
        const warnings = validateBeatPlan(game, plan, 0, { difficulty: 'medium' });
        expect(warnings.some((w) => w.code === 'mass_defeat_unsupported_by_rolls')).toBe(true);
    });
});
