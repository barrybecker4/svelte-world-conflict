import { describe, expect, it } from 'vitest';
import type { GameRecord } from '../../types';
import { applyBookkeepingDiff } from '../../bookkeeping/apply/applyBookkeepingDiff';
import {
    ensureCampaignLevelsState,
    ensureLevelGenerated,
    projectActiveBlueprintMap,
    switchActiveLevel
} from '../levelState';
import { resolveMovementFromBeatPlan } from './beatPlanMovementResolver';
import type { PlayerBeatPlanMovement } from '../../turn/plan/playerBeatPlan';
import { createUnifiedPartyLayout } from '../../party/partyLayout';

const sunlessScenario = {
    id: 'sunless-citadel',
    useBlueprintLevels: true,
    startingLevelId: 'ravine_approach'
} as import('../../types').Scenario;

const cryptScenario = {
    id: 'crypt-of-the-ember-king',
    useBlueprintLevels: true,
    startingLevelId: 'crypt_l1'
} as import('../../types').Scenario;

function ravineGame(): GameRecord {
    const game: GameRecord = {
        gameId: 'resolve-move-test',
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
            chatTail: [],
            party: createUnifiedPartyLayout([0])
        }
    };
    ensureCampaignLevelsState(game, sunlessScenario, [0], 'a');
    game.dnd.explorationMap!.positions['0'] = 'ravine-stairs';
    return game;
}

function townShrineGame(): GameRecord {
    const game = ravineGame();
    switchActiveLevel(game, sunlessScenario, 'town_oakhurst', [0], 'shrine');
    return game;
}

function applyResolvedMove(
    game: GameRecord,
    movement: PlayerBeatPlanMovement,
    narrative = ''
): ReturnType<typeof resolveMovementFromBeatPlan> {
    const validatedMovement = resolveMovementFromBeatPlan(
        game,
        movement,
        [0],
        game.dnd.sheets
    );
    applyBookkeepingDiff(
        game,
        { deltas: [], events: [] },
        Date.now(),
        'main',
        {
            narrative,
            playerTurns: '[Bar / action] (structured movement)',
            validatedMovement
        }
    );
    return validatedMovement;
}

describe('structured movement resolution', () => {
    it('accepts east from ravine-stairs to twisted-grove', () => {
        const game = ravineGame();
        const result = applyResolvedMove(game, { steps: ['e'] });
        expect(result.status).toBe('accepted');
        if (result.status === 'accepted') {
            expect(result.toRoomId).toBe('twisted-grove');
        }
        expect(game.dnd.explorationMap?.positions['0']).toBe('twisted-grove');
    });

    it('rejects south from ravine-stairs (no south exit)', () => {
        const game = ravineGame();
        const result = resolveMovementFromBeatPlan(
            game,
            { steps: ['s'] },
            [0],
            game.dnd.sheets
        );
        expect(result.status).toBe('rejected');
        if (result.status === 'rejected') {
            expect(result.reason).toBe('level_edge');
            expect(result.direction).toBe('s');
        }
        applyBookkeepingDiff(
            game,
            {
                deltas: [],
                events: [],
                mapUpdate: {
                    levelTransition: {
                        fromRoomId: 'ravine-stairs',
                        toLevelId: 'citadel_l1',
                        toRoomId: 'entry-chamber'
                    },
                    move: [{ slot: '0', locationId: 'entry-chamber' }]
                }
            },
            Date.now(),
            'main',
            {
                narrative: 'You descend into the citadel.',
                playerTurns: '[Bar / action] go south',
                validatedMovement: result
            }
        );
        expect(game.dnd.explorationMap?.positions['0']).toBe('ravine-stairs');
        expect(game.dnd.campaignLevels?.activeLevelId).toBe('ravine_approach');
    });

    it('accepts north from entry-chamber into armory', () => {
        const game = ravineGame();
        ensureLevelGenerated(game, sunlessScenario, 'citadel_l1', [0], undefined, 'a');
        game.dnd.campaignLevels!.activeLevelId = 'citadel_l1';
        projectActiveBlueprintMap(game, [0], { '0': 'entry-chamber' });
        const map = game.dnd.explorationMap!;
        for (const conn of map.connections) {
            if (
                (conn.from === 'entry-chamber' && conn.to === 'armory') ||
                (conn.from === 'armory' && conn.to === 'entry-chamber')
            ) {
                conn.doorOpen = true;
            }
        }

        const result = resolveMovementFromBeatPlan(
            game,
            { steps: ['n'] },
            [0],
            game.dnd.sheets
        );
        expect(result.status).toBe('accepted');
        if (result.status === 'accepted') {
            expect(result.toRoomId).toBe('armory');
        }
    });

    it('exits town to ravine when taking the road transition from shrine', () => {
        const game = townShrineGame();
        const result = applyResolvedMove(game, {
            levelTransition: { toLevelId: 'ravine_approach', toRoomId: 'old-road' }
        });
        expect(result.status).toBe('accepted');
        if (result.status === 'accepted') {
            expect(result.mapUpdate.levelTransition?.toLevelId).toBe('ravine_approach');
            expect(result.mapUpdate.levelTransition?.toRoomId).toBe('old-road');
        }
        expect(game.dnd.campaignLevels?.activeLevelId).toBe('ravine_approach');
        expect(game.dnd.explorationMap?.blueprintLevelId).toBe('ravine_approach');
        expect(game.dnd.explorationMap?.positions['0']).toBe('old-road');
        expect(game.dnd.explorationMap?.locations['old-road']).toBeDefined();
        expect(game.dnd.explorationMap?.locations['market-square']).toBeUndefined();
    });

    it('does not move when beat plan has movement none', () => {
        const game = ravineGame();
        const result = applyResolvedMove(game, { status: 'none' });
        expect(result.status).toBe('none');
        expect(game.dnd.explorationMap?.positions['0']).toBe('ravine-stairs');
    });

    it('does not move from narrative-only travel without validated movement', () => {
        const game = ravineGame();
        applyBookkeepingDiff(
            game,
            { deltas: [], events: [] },
            Date.now(),
            'main',
            {
                narrative: 'The party heads east into the grove without warning.',
                playerTurns: '[Bar / action] examine the ground',
                validatedMovement: { status: 'none' }
            }
        );
        expect(game.dnd.explorationMap?.positions['0']).toBe('ravine-stairs');
    });

    it('accepts north from ravine-stairs to collapsed-courtyard', () => {
        const game = ravineGame();
        const result = applyResolvedMove(game, { steps: ['n'] });
        expect(result.status).toBe('accepted');
        expect(game.dnd.explorationMap?.positions['0']).toBe('collapsed-courtyard');
    });

    it('accepts west from ravine-stairs to old-road', () => {
        const game = ravineGame();
        applyResolvedMove(game, { steps: ['w'] });
        expect(game.dnd.explorationMap?.positions['0']).toBe('old-road');
    });

    it('descends from descent-stairs into warrens via levelTransition', () => {
        const game = ravineGame();
        ensureLevelGenerated(game, sunlessScenario, 'citadel_l1', [0], undefined, 'a');
        ensureLevelGenerated(game, sunlessScenario, 'citadel_l2', [0], undefined, 'a');
        game.dnd.campaignLevels!.activeLevelId = 'citadel_l1';
        projectActiveBlueprintMap(game, [0], { '0': 'descent-stairs' });

        const result = applyResolvedMove(game, {
            levelTransition: { toLevelId: 'citadel_l2', toRoomId: 'chasm-landing' }
        });
        expect(result.status).toBe('accepted');
        if (result.status === 'accepted') {
            expect(result.mapUpdate.levelTransition?.toLevelId).toBe('citadel_l2');
            expect(result.mapUpdate.levelTransition?.toRoomId).toBe('chasm-landing');
        }
        expect(game.dnd.campaignLevels?.activeLevelId).toBe('citadel_l2');
        expect(game.dnd.explorationMap?.blueprintLevelId).toBe('citadel_l2');
        expect(game.dnd.explorationMap?.positions['0']).toBe('chasm-landing');
        expect(game.dnd.explorationMap?.locations['descent-stairs']).toBeUndefined();
    });

    it('ascends from chasm-landing to upper halls via levelTransition', () => {
        const game = ravineGame();
        ensureLevelGenerated(game, sunlessScenario, 'citadel_l1', [0], undefined, 'a');
        ensureLevelGenerated(game, sunlessScenario, 'citadel_l2', [0], undefined, 'a');
        game.dnd.campaignLevels!.activeLevelId = 'citadel_l2';
        projectActiveBlueprintMap(game, [0], { '0': 'chasm-landing' });

        const result = applyResolvedMove(game, {
            levelTransition: { toLevelId: 'citadel_l1', toRoomId: 'descent-stairs' }
        });
        expect(result.status).toBe('accepted');
        if (result.status === 'accepted') {
            expect(result.mapUpdate.levelTransition?.toLevelId).toBe('citadel_l1');
            expect(result.mapUpdate.levelTransition?.toRoomId).toBe('descent-stairs');
        }
        expect(game.dnd.campaignLevels?.activeLevelId).toBe('citadel_l1');
        expect(game.dnd.explorationMap?.blueprintLevelId).toBe('citadel_l1');
        expect(game.dnd.explorationMap?.positions['0']).toBe('descent-stairs');
        expect(game.dnd.explorationMap?.locations['chasm-landing']).toBeUndefined();
    });

    it('ascends from entry-chamber to ravine after exploring south and back north', () => {
        const game = ravineGame();
        ensureLevelGenerated(game, sunlessScenario, 'citadel_l1', [0], undefined, 'a');
        game.dnd.campaignLevels!.activeLevelId = 'citadel_l1';
        projectActiveBlueprintMap(game, [0], { '0': 'entry-chamber' });

        applyResolvedMove(game, { steps: ['s'] });
        expect(game.dnd.explorationMap?.positions['0']).toBe('descent-stairs');
        applyResolvedMove(game, { steps: ['n'] });
        expect(game.dnd.explorationMap?.positions['0']).toBe('entry-chamber');

        const result = applyResolvedMove(game, {
            levelTransition: { toLevelId: 'ravine_approach', toRoomId: 'ravine-stairs' }
        });
        expect(result.status).toBe('accepted');
        expect(game.dnd.campaignLevels?.activeLevelId).toBe('ravine_approach');
        expect(game.dnd.explorationMap?.blueprintLevelId).toBe('ravine_approach');
        expect(game.dnd.explorationMap?.positions['0']).toBe('ravine-stairs');
        expect(game.dnd.explorationMap?.locations['entry-chamber']).toBeUndefined();
    });

    it('rejects level transition when party is not at the transition source room', () => {
        const game = ravineGame();
        ensureLevelGenerated(game, sunlessScenario, 'citadel_l1', [0], undefined, 'a');
        game.dnd.campaignLevels!.activeLevelId = 'citadel_l1';
        projectActiveBlueprintMap(game, [0], { '0': 'kobold-lair' });

        const result = resolveMovementFromBeatPlan(
            game,
            { levelTransition: { toLevelId: 'ravine_approach', toRoomId: 'ravine-stairs' } },
            [0],
            game.dnd.sheets
        );
        expect(result.status).toBe('rejected');
    });

    it('ascends from rune-antechamber to outer halls via levelTransition', () => {
        const game = ravineGame();
        game.dnd.scenarioId = 'crypt-of-the-ember-king';
        ensureCampaignLevelsState(game, cryptScenario, [0], 'a');
        ensureLevelGenerated(game, cryptScenario, 'crypt_l1', [0], undefined, 'a');
        ensureLevelGenerated(game, cryptScenario, 'crypt_l2', [0], undefined, 'a');
        game.dnd.campaignLevels!.activeLevelId = 'crypt_l2';
        projectActiveBlueprintMap(game, [0], { '0': 'rune-antechamber' });

        const result = applyResolvedMove(game, {
            levelTransition: { toLevelId: 'crypt_l1', toRoomId: 'descent-stairs' }
        });
        expect(result.status).toBe('accepted');
        if (result.status === 'accepted') {
            expect(result.mapUpdate.levelTransition?.toLevelId).toBe('crypt_l1');
            expect(result.mapUpdate.levelTransition?.toRoomId).toBe('descent-stairs');
        }
        expect(game.dnd.campaignLevels?.activeLevelId).toBe('crypt_l1');
        expect(game.dnd.explorationMap?.blueprintLevelId).toBe('crypt_l1');
        expect(game.dnd.explorationMap?.positions['0']).toBe('descent-stairs');
        expect(game.dnd.explorationMap?.locations['rune-antechamber']).toBeUndefined();
    });
});
