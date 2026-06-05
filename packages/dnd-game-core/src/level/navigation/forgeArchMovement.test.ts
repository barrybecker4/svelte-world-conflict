import { describe, expect, it } from 'vitest';
import type { GameRecord } from '../../types';
import { parseBookkeepingDiff } from '../../bookkeeping/schema';
import { applyBookkeepingDiff } from '../../bookkeeping/apply/applyBookkeepingDiff';
import { applyBlueprintMapUpdate } from '../runtime/applyBlueprintMapUpdate';
import { ensureCampaignLevelsState } from '../levelState';
import { resolveMovementFromBeatPlan } from '../movement/beatPlanMovementResolver';
import type { PlayerBeatPlanMovement } from '../../turn/plan/playerBeatPlan';
import { createUnifiedPartyLayout } from '../../party/partyLayout';

function forgeGameAt(roomId: string): GameRecord {
    const game: GameRecord = {
        gameId: 'forge-arch-test',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 4,
        players: [{ slotIndex: 0, name: 'Bar', color: '#f00' }],
        createdAt: Date.now(),
        dnd: {
            scenarioId: 'forge-of-fury',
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
        id: 'forge-of-fury',
        useBlueprintLevels: true,
        startingLevelId: 'stone_tooth_pass'
    } as import('../../types').Scenario;
    ensureCampaignLevelsState(game, scenario, [0]);
    game.dnd.explorationMap!.positions['0'] = roomId;
    return game;
}

function applyMove(game: GameRecord, movement: PlayerBeatPlanMovement) {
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
        { narrative: 'GM prose', playerTurns: '[Bar / action] (structured movement)', validatedMovement }
    );
    return validatedMovement;
}

describe('forge glacier arch movement', () => {
    it('moves south through arch into citadel from glacier-arch', () => {
        const game = forgeGameAt('glacier-arch');
        const result = applyMove(game, { destinationRoomId: 'frost-stairs' });
        expect(result.status).toBe('accepted');
        if (result.status === 'accepted') {
            expect(result.toRoomId).toBe('frost-stairs');
            expect(result.mapUpdate.levelTransition).toBeUndefined();
        }
        expect(game.dnd.explorationMap?.positions['0']).toBe('frost-stairs');
        expect(game.dnd.campaignLevels?.activeLevelId).toBe('stone_tooth_pass');
    });

    it('steps to frost-stairs before descending from glacier-arch', () => {
        const game = forgeGameAt('glacier-arch');
        const result = applyMove(game, { destinationRoomId: 'frost-stairs' });
        expect(result.status).toBe('accepted');
        if (result.status === 'accepted') {
            expect(result.toRoomId).toBe('frost-stairs');
            expect(result.mapUpdate.levelTransition).toBeUndefined();
        }
        expect(game.dnd.explorationMap?.positions['0']).toBe('frost-stairs');
    });

    it('descends stairs from frost-stairs into glacier hold', () => {
        const game = forgeGameAt('frost-stairs');
        const result = applyMove(game, {
            levelTransition: { toLevelId: 'forge_l1', toRoomId: 'frost-arch' }
        });
        expect(result.status).toBe('accepted');
        if (result.status === 'accepted') {
            expect(result.toRoomId).toBe('frost-arch');
            expect(result.mapUpdate.levelTransition?.toLevelId).toBe('forge_l1');
        }
        expect(game.dnd.campaignLevels?.activeLevelId).toBe('forge_l1');
        expect(game.dnd.explorationMap?.positions['0']).toBe('frost-arch');
    });

    it('arch then descend updates map through both rooms', () => {
        const game = forgeGameAt('glacier-arch');
        applyMove(game, { destinationRoomId: 'frost-stairs' });
        applyMove(game, {
            levelTransition: { toLevelId: 'forge_l1', toRoomId: 'frost-arch' }
        });
        expect(game.dnd.campaignLevels?.activeLevelId).toBe('forge_l1');
        expect(game.dnd.explorationMap?.positions['0']).toBe('frost-arch');
    });

    it('applies citadel entry when bookkeeping move lacks level transition', () => {
        const game = forgeGameAt('frost-stairs');
        applyBlueprintMapUpdate(
            game,
            {
                move: [{ slot: '0', locationId: 'frost-arch' }],
                reveal: [{ roomId: 'frost-arch' }]
            },
            ['0']
        );
        expect(game.dnd.campaignLevels?.activeLevelId).toBe('forge_l1');
        expect(game.dnd.explorationMap?.positions['0']).toBe('frost-arch');
    });

    it('does not switch levels from bookkeeping alone when validation is none', () => {
        const game = forgeGameAt('frost-stairs');
        const diff = parseBookkeepingDiff({ deltas: [], events: [] });
        applyBookkeepingDiff(game, diff!, Date.now(), 'main', {
            narrative: 'You descend the worn stairs into the citadel below.',
            playerTurns: '[Barry] descend the staircase',
            validatedMovement: { status: 'none' }
        });
        expect(game.dnd.campaignLevels?.activeLevelId).toBe('stone_tooth_pass');
        expect(game.dnd.explorationMap?.positions['0']).toBe('frost-stairs');
    });
});
