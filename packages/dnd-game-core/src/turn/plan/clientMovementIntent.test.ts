import { describe, expect, it } from 'vitest';
import type { ChatMessage, GameRecord, Scenario } from '../../types';
import { createStarterSheet } from '../../lifecycle/phases';
import { ensureCampaignLevelsState, ensureLevelGenerated, projectActiveBlueprintMap } from '../../level/levelState';
import {
    hasBlockedMapUiMovementDuringCombat,
    mergeClientMovementIntoBeatPlan,
    movementIntentFromBatch,
    movementIntentFromTransitionActionText,
    parseClientMovementIntent
} from './clientMovementIntent';
import { emptyBeatPlan, type PlayerBeatPlan } from './playerBeatPlan';

const sunlessScenario = {
    id: 'sunless-citadel',
    useBlueprintLevels: true,
    startingLevelId: 'ravine_approach'
} as import('../../types').Scenario;

function descentStairsGame(): GameRecord {
    const game: GameRecord = {
        gameId: 'client-intent-test',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 4,
        players: [{ slotIndex: 0, name: 'Bar', color: '#f00' }],
        createdAt: Date.now(),
        dnd: {
            scenarioId: 'sunless-citadel',
            sheets: {
                '0': {
                    id: 'sheet-0',
                    ownerSlot: 0,
                    name: 'Bar',
                    class: 'Fighter',
                    race: 'Human',
                    gender: 'Male',
                    level: 1,
                    hp: { current: 10, max: 10 },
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
                    gold: 10,
                    notes: ''
                }
            },
            log: { compressedSummary: '', recentEvents: [] },
            chatTail: []
        }
    };
    ensureCampaignLevelsState(game, sunlessScenario, [0], 'a');
    ensureLevelGenerated(game, sunlessScenario, 'citadel_l1', [0], undefined, 'a');
    game.dnd.campaignLevels!.activeLevelId = 'citadel_l1';
    projectActiveBlueprintMap(game, [0], { '0': 'descent-stairs' });
    return game;
}

function chasmLandingGame(): GameRecord {
    const game = descentStairsGame();
    ensureLevelGenerated(game, sunlessScenario, 'citadel_l2', [0], undefined, 'a');
    game.dnd.campaignLevels!.activeLevelId = 'citadel_l2';
    projectActiveBlueprintMap(game, [0], { '0': 'chasm-landing' });
    return game;
}

describe('parseClientMovementIntent', () => {
    it('rejects levelTransition without toRoomId', () => {
        expect(parseClientMovementIntent({ levelTransition: { kind: 'descend' } })).toBeUndefined();
        expect(parseClientMovementIntent({ levelTransition: {} })).toBeUndefined();
    });

    it('accepts levelTransition with toRoomId', () => {
        expect(
            parseClientMovementIntent({
                levelTransition: { kind: 'descend', toLevelId: 'citadel_l2', toRoomId: 'chasm-landing' }
            })
        ).toEqual({
            levelTransition: { kind: 'descend', toLevelId: 'citadel_l2', toRoomId: 'chasm-landing' }
        });
    });
});

describe('movementIntentFromTransitionActionText', () => {
    it('maps descend the staircase at descent-stairs to chasm-landing', () => {
        const game = descentStairsGame();
        expect(
            movementIntentFromTransitionActionText(game, 'descent-stairs', 'descend the staircase')
        ).toEqual({
            levelTransition: {
                kind: 'descend',
                toLevelId: 'citadel_l2',
                toRoomId: 'chasm-landing'
            }
        });
    });

    it('maps climb back up the stairs at chasm-landing to descent-stairs', () => {
        const game = chasmLandingGame();
        expect(
            movementIntentFromTransitionActionText(game, 'chasm-landing', 'climb back up the stairs')
        ).toEqual({
            levelTransition: {
                kind: 'ascend',
                toLevelId: 'citadel_l1',
                toRoomId: 'descent-stairs'
            }
        });
    });

    it('does not infer paraphrased stair travel from player text', () => {
        const game = chasmLandingGame();
        expect(
            movementIntentFromTransitionActionText(game, 'chasm-landing', 'proceed slowly up the stairs')
        ).toBeUndefined();
        expect(movementIntentFromTransitionActionText(game, 'chasm-landing', 'keep climbing')).toBeUndefined();
    });
});

describe('movementIntentFromBatch', () => {
    it('recovers level transition from action text when movementIntent is absent', () => {
        const game = descentStairsGame();
        const messages: ChatMessage[] = [
            {
                id: '1',
                t: 1,
                authorSlot: 0,
                kind: 'action',
                text: 'descend the staircase'
            }
        ];
        expect(movementIntentFromBatch(messages, game)).toEqual({
            levelTransition: {
                kind: 'descend',
                toLevelId: 'citadel_l2',
                toRoomId: 'chasm-landing'
            }
        });
    });

});

function combatRoomGame(): GameRecord {
    const game: GameRecord = {
        gameId: 'combat-move-lock',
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
    } as Scenario;
    ensureCampaignLevelsState(game, scenario, [0], 'a');
    game.dnd.campaignLevels!.activeLevelId = 'citadel_l1';
    ensureLevelGenerated(game, scenario, 'citadel_l1', [0], undefined, 'a');
    projectActiveBlueprintMap(game, [0], { '0': 'entry-chamber' });
    const levelState = game.dnd.campaignLevels!.levelsById.citadel_l1!;
    levelState.blueprint.entities.push({
        id: 'wolf-0',
        kind: 'monster',
        roomId: 'entry-chamber',
        label: 'Wolf',
        count: 1,
        entityId: 'wolf'
    });
    levelState.revealState.entityStates['wolf-0'] = 'active';
    return game;
}

describe('combat map movement lock', () => {
    it('blocks map UI movementIntent while hostiles share the room', () => {
        const game = combatRoomGame();
        const messages: ChatMessage[] = [
            {
                id: '1',
                t: 1,
                authorSlot: 0,
                kind: 'action',
                text: 'Head west into Beast Pens.',
                movementIntent: { destinationRoomId: 'beast-pens' }
            }
        ];
        expect(hasBlockedMapUiMovementDuringCombat(messages, game, 0)).toBe(true);
        expect(movementIntentFromBatch(messages, game, 0)).toBeUndefined();
        expect(mergeClientMovementIntoBeatPlan(emptyBeatPlan(), messages, game, 0).movement).toEqual({
            status: 'none'
        });
    });

    it('still allows typed transition text without movementIntent during combat', () => {
        const game = descentStairsGame();
        const levelState = game.dnd.campaignLevels!.levelsById.citadel_l1!;
        levelState.blueprint.entities.push({
            id: 'wolf-0',
            kind: 'monster',
            roomId: 'descent-stairs',
            label: 'Wolf',
            count: 1,
            entityId: 'wolf'
        });
        levelState.revealState.entityStates['wolf-0'] = 'active';
        const messages: ChatMessage[] = [
            {
                id: '1',
                t: 1,
                authorSlot: 0,
                kind: 'action',
                text: 'descend the staircase'
            }
        ];
        expect(hasBlockedMapUiMovementDuringCombat(messages, game, 0)).toBe(false);
        expect(movementIntentFromBatch(messages, game, 0)?.levelTransition?.toRoomId).toBe(
            'chasm-landing'
        );
    });
});

describe('mergeClientMovementIntoBeatPlan', () => {
    it('copies client movementIntent when beat plan movement is none', () => {
        const plan = emptyBeatPlan();
        const messages: ChatMessage[] = [
            {
                id: '1',
                t: 1,
                authorSlot: 0,
                kind: 'action',
                text: 'Go west.',
                movementIntent: { steps: ['w'] }
            }
        ];
        const merged = mergeClientMovementIntoBeatPlan(plan, messages);
        expect(merged.movement).toEqual({ steps: ['w'] });
    });

    it('leaves beat plan movement when already set', () => {
        const plan: PlayerBeatPlan = { movement: { steps: ['n'] }, rolls: [] };
        const messages: ChatMessage[] = [
            {
                id: '1',
                t: 1,
                authorSlot: 0,
                kind: 'action',
                text: 'Go west.',
                movementIntent: { steps: ['w'] }
            }
        ];
        const merged = mergeClientMovementIntoBeatPlan(plan, messages);
        expect(merged.movement).toEqual({ steps: ['n'] });
    });

    it('copies client movementIntent when beat plan has empty steps object', () => {
        const plan: PlayerBeatPlan = { movement: { steps: [] }, rolls: [] };
        const messages: ChatMessage[] = [
            {
                id: '1',
                t: 1,
                authorSlot: 0,
                kind: 'action',
                text: 'Go west.',
                movementIntent: { steps: ['w'] }
            }
        ];
        const merged = mergeClientMovementIntoBeatPlan(plan, messages);
        expect(merged.movement).toEqual({ steps: ['w'] });
    });

    it('returns plan unchanged when batch has no movementIntent', () => {
        const plan = emptyBeatPlan();
        const messages: ChatMessage[] = [
            {
                id: '1',
                t: 1,
                authorSlot: 0,
                kind: 'action',
                text: 'Attack.'
            }
        ];
        expect(mergeClientMovementIntoBeatPlan(plan, messages)).toEqual(plan);
    });

    it('merges recovered level transition from action text when beat plan movement is none', () => {
        const game = descentStairsGame();
        const plan = emptyBeatPlan();
        const messages: ChatMessage[] = [
            {
                id: '1',
                t: 1,
                authorSlot: 0,
                kind: 'action',
                text: 'descend the staircase'
            }
        ];
        const merged = mergeClientMovementIntoBeatPlan(plan, messages, game);
        expect(merged.movement).toEqual({
            levelTransition: {
                kind: 'descend',
                toLevelId: 'citadel_l2',
                toRoomId: 'chasm-landing'
            }
        });
    });
});
