import { describe, expect, it } from 'vitest';
import type { ChatMessage, GameRecord } from '../types';
import { applyBookkeepingDiff } from '../sheet/sheetUpdates';
import {
    ensureCampaignLevelsState,
    ensureLevelGenerated,
    projectActiveBlueprintMap,
    switchActiveLevel
} from './levelState';
import { resolvePlayerMovement } from './resolvePlayerMovement';

const sunlessScenario = {
    id: 'sunless-citadel',
    useBlueprintLevels: true,
    startingLevelId: 'ravine_approach'
} as import('../types').Scenario;

const cryptScenario = {
    id: 'crypt-of-the-ember-king',
    useBlueprintLevels: true,
    startingLevelId: 'crypt_l1'
} as import('../types').Scenario;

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
            party: { groups: [{ threadId: 'main', memberSlots: [0] }] }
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

function actionMessage(text: string): ChatMessage {
    return {
        id: `msg-${text}`,
        t: Date.now(),
        authorSlot: 0,
        kind: 'action',
        text,
        threadId: 'main'
    };
}

function applyResolvedMove(game: GameRecord, text: string, narrative = ''): ReturnType<typeof resolvePlayerMovement> {
    const validatedMovement = resolvePlayerMovement({
        game,
        playerMessages: [actionMessage(text)],
        witnessingSlots: [0],
        sheets: game.dnd.sheets
    });
    applyBookkeepingDiff(
        game,
        { deltas: [], events: [] },
        Date.now(),
        'main',
        {
            narrative,
            playerTurns: `[Bar / action] ${text}`,
            validatedMovement
        }
    );
    return validatedMovement;
}

describe('resolvePlayerMovement', () => {
    it('accepts east from ravine-stairs to twisted-grove', () => {
        const game = ravineGame();
        const result = applyResolvedMove(game, 'go east');
        expect(result.status).toBe('accepted');
        if (result.status === 'accepted') {
            expect(result.toRoomId).toBe('twisted-grove');
        }
        expect(game.dnd.explorationMap?.positions['0']).toBe('twisted-grove');
    });

    it('rejects south from ravine-stairs (no south exit)', () => {
        const game = ravineGame();
        const result = resolvePlayerMovement({
            game,
            playerMessages: [actionMessage('go south')],
            witnessingSlots: [0],
            sheets: game.dnd.sheets
        });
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

        const result = resolvePlayerMovement({
            game,
            playerMessages: [actionMessage('go north')],
            witnessingSlots: [0],
            sheets: game.dnd.sheets
        });
        expect(result.status).toBe('accepted');
        if (result.status === 'accepted') {
            expect(result.toRoomId).toBe('armory');
        }
    });

    it('exits town to ravine when taking the road transition from shrine', () => {
        const game = townShrineGame();
        const result = applyResolvedMove(game, 'take road to the ravine');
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

    it('does not move when player batch has no travel intent', () => {
        const game = ravineGame();
        const result = applyResolvedMove(game, 'I attack the kobold with my sword.');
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
        const result = applyResolvedMove(game, 'explore north');
        expect(result.status).toBe('accepted');
        expect(game.dnd.explorationMap?.positions['0']).toBe('collapsed-courtyard');
    });

    it('accepts west from ravine-stairs to old-road', () => {
        const game = ravineGame();
        applyResolvedMove(game, 'go west');
        expect(game.dnd.explorationMap?.positions['0']).toBe('old-road');
    });

    it('returns to ember hollow when party asks to go back to the nearest town from the crypt', () => {
        const game = ravineGame();
        game.dnd.scenarioId = 'crypt-of-the-ember-king';
        ensureCampaignLevelsState(game, cryptScenario, [0], 'a');
        game.dnd.campaignLevels!.activeLevelId = 'crypt_l2';
        ensureLevelGenerated(game, cryptScenario, 'crypt_l2', [0], undefined, 'a');
        projectActiveBlueprintMap(game, [0], { '0': 'cult-altar' });

        const result = applyResolvedMove(game, 'return to the nearest town');
        expect(result.status).toBe('accepted');
        if (result.status === 'accepted') {
            expect(result.mapUpdate.levelTransition?.toLevelId).toBe('ember_hollow');
            expect(result.mapUpdate.levelTransition?.toRoomId).toBe('village-square');
        }
        expect(game.dnd.campaignLevels?.activeLevelId).toBe('ember_hollow');
        expect(game.dnd.explorationMap?.blueprintLevelId).toBe('ember_hollow');
        expect(game.dnd.explorationMap?.positions['0']).toBe('village-square');
        expect(game.dnd.explorationMap?.locations['cult-altar']).toBeUndefined();
    });
});
