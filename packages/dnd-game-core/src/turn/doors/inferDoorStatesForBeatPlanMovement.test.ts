import { describe, it, expect } from 'vitest';
import type { GameRecord } from '../../types';
import { createStarterSheet } from '../../lifecycle/phases';
import {
    ensureCampaignLevelsState,
    ensureLevelGenerated,
    projectActiveBlueprintMap
} from '../../level/levelState';
import { applyDoorStatesFromBeatPlan } from './applyDoorStatesFromBeatPlan';
import { enrichBeatPlanDoorStates } from './beatPlanDoors';
import { inferDoorStatesForBeatPlanMovement } from './inferDoorStatesForBeatPlanMovement';
import { resolveBlueprintCompassSteps } from '../../level/movement/blueprintMovementResolver';
import type { PlayerBeatPlan } from '../plan/playerBeatPlan';

function entryChamberGame(): GameRecord {
    const game: GameRecord = {
        gameId: 'infer-door-test',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 4,
        players: [],
        createdAt: Date.now(),
        dnd: {
            scenarioId: 'sunless-citadel',
            sheets: { '0': createStarterSheet(0, 'Bari', 'Monk', 'Human') },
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

describe('inferDoorStatesForBeatPlanMovement', () => {
    it('infers west door open when beat plan steps west through closed door', () => {
        const game = entryChamberGame();
        const inferred = inferDoorStatesForBeatPlanMovement(game, { steps: ['w'] }, 0);
        expect(inferred).toEqual([
            { from: 'entry-chamber', to: 'trapped-corridor', open: true }
        ]);
    });

    it('does not infer door open from destinationRoomId alone', () => {
        const game: GameRecord = {
            gameId: 'infer-dest-test',
            status: 'ACTIVE',
            hostSlotIndex: 0,
            maxPlayers: 4,
            players: [],
            createdAt: Date.now(),
            dnd: {
                scenarioId: 'crypt-of-the-ember-king',
                sheets: { '0': createStarterSheet(0, 'Bari', 'Monk', 'Human') },
                log: { compressedSummary: '', recentEvents: [] },
                chatTail: []
            }
        };
        const scenario = {
            id: 'crypt-of-the-ember-king',
            useBlueprintLevels: true,
            startingLevelId: 'crypt_l1'
        } as import('../types').Scenario;
        ensureCampaignLevelsState(game, scenario, [0], 'a');
        game.dnd.campaignLevels!.activeLevelId = 'crypt_l1';
        ensureLevelGenerated(game, scenario, 'crypt_l1', [0], undefined, 'a');
        projectActiveBlueprintMap(game, [0], { '0': 'sealed-doors' });

        const inferred = inferDoorStatesForBeatPlanMovement(
            game,
            { destinationRoomId: 'guardian-hall' },
            0
        );
        expect(inferred).toEqual([]);
    });

    it('enriched beat plan opens door and allows west movement', () => {
        const game = entryChamberGame();
        const plan: PlayerBeatPlan = {
            movement: { steps: ['w'] },
            rolls: []
        };
        const enriched = enrichBeatPlanDoorStates(game, plan, 0);
        expect(enriched.doorStates).toEqual([
            { from: 'entry-chamber', to: 'trapped-corridor', open: true }
        ]);
        expect(applyDoorStatesFromBeatPlan(game, enriched, [0])).toBe(true);

        const stepped = resolveBlueprintCompassSteps(
            game,
            'citadel_l1',
            'entry-chamber',
            ['w']
        );
        expect('roomId' in stepped).toBe(true);
        if ('roomId' in stepped) {
            expect(stepped.roomId).toBe('trapped-corridor');
        }
    });
});
