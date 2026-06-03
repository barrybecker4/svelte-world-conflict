import { describe, expect, it } from 'vitest';
import type { ChatMessage, GameRecord } from '../types';
import { buildMapViewForSlot } from '../map/explorationMap';
import { applyBookkeepingDiff } from '../bookkeeping/apply/applyBookkeepingDiff';
import { ensureCampaignLevelsState } from './levelState';
import { resolveMovementFromBeatPlan } from './movement/beatPlanMovementResolver';
import type { PlayerBeatPlanMovement } from '../turn/playerBeatPlan';
import { createUnifiedPartyLayout } from '../party/partyLayout';

function ravineTopGame(): GameRecord {
    const game: GameRecord = {
        gameId: 'ravine-south-test',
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
    const scenario = {
        id: 'sunless-citadel',
        useBlueprintLevels: true,
        startingLevelId: 'ravine_approach'
    } as import('../types').Scenario;
    ensureCampaignLevelsState(game, scenario, [0], 'a');
    game.dnd.explorationMap!.positions['0'] = 'ravine-stairs';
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

function applyValidatedMove(
    game: GameRecord,
    movement: PlayerBeatPlanMovement,
    narrative: string,
    playerTurns: string
): void {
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
        { narrative, playerTurns, validatedMovement }
    );
}

function mapView(game: GameRecord) {
    return buildMapViewForSlot(
        game.dnd.explorationMap!,
        0,
        game.dnd.sheets,
        game.players
    );
}

describe('ravine south exploration', () => {
    it('shows ravine-stairs to the south after exploring north from the start', () => {
        const game = ravineTopGame();
        applyValidatedMove(
            game,
            { steps: ['n'] },
            'Bari ventures north along the ravine, twisted trees looming closer ahead.',
            'explore north'
        );
        const view = mapView(game);
        expect(game.dnd.explorationMap?.positions['0']).toBe('collapsed-courtyard');
        expect(view.locations.map((l) => l.id).sort()).toEqual([
            'collapsed-courtyard',
            'ravine-stairs'
        ]);
        expect(view.connections.length).toBeGreaterThan(0);
        expect(view.visibleTiles.size).toBeGreaterThan(24);
        const stairsRegion = view.regions['ravine-stairs'];
        const collapsedRegion = view.regions['collapsed-courtyard'];
        expect(stairsRegion).toBeDefined();
        expect(collapsedRegion).toBeDefined();
        expect(collapsedRegion!.y).toBeLessThan(stairsRegion!.y);
    });

    it('reveals twisted-grove when heading east from ravine-stairs', () => {
        const game = ravineTopGame();
        applyValidatedMove(
            game,
            { steps: ['e'] },
            'As Bar heads east, the twisted branches of the ancient grove part to allow her passage.',
            '[Bar] go east'
        );
        const view = mapView(game);
        expect(game.dnd.explorationMap?.positions['0']).toBe('twisted-grove');
        expect(view.locations.map((l) => l.id).sort()).toEqual(['ravine-stairs', 'twisted-grove']);
        expect(view.visibleTiles.size).toBeGreaterThan(48);
    });

    it('moves east from ravine-stairs into twisted-grove and expands the map', () => {
        const game = ravineTopGame();
        applyValidatedMove(
            game,
            { steps: ['e'] },
            'You pick your way east along the ravine rim toward the twisted grove.',
            '[Barry] go east'
        );
        const view = mapView(game);
        expect(game.dnd.campaignLevels?.activeLevelId).toBe('ravine_approach');
        expect(game.dnd.explorationMap?.positions['0']).toBe('twisted-grove');
        expect(view.locations.map((l) => l.id)).toContain('twisted-grove');
        expect(view.locations.map((l) => l.id)).toContain('ravine-stairs');
        expect(view.visibleTiles.size).toBeGreaterThan(24);
    });

    it('moves west from ravine-stairs toward old-road and reveals the cart track', () => {
        const game = ravineTopGame();
        applyValidatedMove(
            game,
            { steps: ['w'] },
            'Bar follows the old cart track west along the ravine edge.',
            '[Barry] go west'
        );
        const view = mapView(game);
        expect(game.dnd.explorationMap?.positions['0']).toBe('old-road');
        expect(view.locations.map((l) => l.id)).toContain('old-road');
        expect(view.locations.map((l) => l.id)).toContain('ravine-stairs');
    });

    it('rejects south from ravine-stairs instead of descending into citadel', () => {
        const game = ravineTopGame();
        const validatedMovement = resolveMovementFromBeatPlan(
            game,
            { steps: ['s'] },
            [0],
            game.dnd.sheets
        );
        expect(validatedMovement.status).toBe('rejected');
        if (validatedMovement.status === 'rejected') {
            expect(validatedMovement.reason).toBe('level_edge');
        }
    });

    it('recovers visible tiles when grid data is missing', () => {
        const game = ravineTopGame();
        delete game.dnd.explorationMap!.grid;
        delete game.dnd.explorationMap!.regions;
        const view = mapView(game);
        expect(view.locations.length).toBeGreaterThan(0);
        expect(view.visibleTiles.size).toBeGreaterThan(0);
    });

    it('ignores bookkeeping citadel transition when player goes south', () => {
        const game = ravineTopGame();
        const validatedMovement = resolveMovementFromBeatPlan(
            game,
            { steps: ['s'] },
            [0],
            game.dnd.sheets
        );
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
                narrative: 'You descend the worn stairs into the citadel below.',
                playerTurns: '[Barry] go south',
                validatedMovement
            }
        );
        expect(game.dnd.campaignLevels?.activeLevelId).toBe('ravine_approach');
        expect(game.dnd.explorationMap?.positions['0']).toBe('ravine-stairs');
        const view = mapView(game);
        expect(view.visibleTiles.size).toBeGreaterThan(0);
    });
});
