import { describe, it, expect } from 'vitest';
import type { GameRecord } from '../types';
import { createStarterSheet } from '../lifecycle/phases';
import {
    ensureCampaignLevelsState,
    ensureLevelGenerated,
    projectActiveBlueprintMap
} from '../level/levelState';
import { applyDoorStatesFromBeatPlan } from './applyDoorStatesFromBeatPlan';
import { enforceBookkeepingPolicy } from '../bookkeeping/bookkeepingPolicy';
import { parseBookkeepingDiff } from '../bookkeeping/bookkeeping';
import type { PlayerBeatPlan } from './playerBeatPlan';

function minimalGame(): GameRecord {
    return {
        gameId: 'door-test',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 4,
        players: [],
        createdAt: Date.now(),
        dnd: {
            scenarioId: 'sunless-citadel',
            sheets: { '0': createStarterSheet(0, 'Barry', 'Fighter', 'Human') },
            log: { compressedSummary: '', recentEvents: [] },
            chatTail: []
        }
    };
}

describe('applyDoorStatesFromBeatPlan', () => {
    it('opens west door from beat plan before movement', () => {
        const game = minimalGame();
        const scenario = {
            id: 'sunless-citadel',
            useBlueprintLevels: true,
            startingLevelId: 'ravine_approach'
        } as import('../types').Scenario;
        ensureCampaignLevelsState(game, scenario, [0], 'a');
        game.dnd.campaignLevels!.activeLevelId = 'citadel_l1';
        ensureLevelGenerated(game, scenario, 'citadel_l1', [0], undefined, 'a');
        projectActiveBlueprintMap(game, [0], { '0': 'entry-chamber' });

        const plan: PlayerBeatPlan = {
            movement: { status: 'none' },
            rolls: [],
            doorStates: [{ from: 'entry-chamber', to: 'trapped-corridor', open: true }]
        };
        expect(applyDoorStatesFromBeatPlan(game, plan, [0])).toBe(true);

        const westConn = game.dnd.explorationMap!.connections.find(
            (c) =>
                (c.from === 'entry-chamber' && c.to === 'trapped-corridor') ||
                (c.from === 'trapped-corridor' && c.to === 'entry-chamber')
        );
        expect(westConn?.doorOpen).toBe(true);
    });

    it('ignores invented room ids', () => {
        const game = minimalGame();
        const scenario = {
            id: 'sunless-citadel',
            useBlueprintLevels: true,
            startingLevelId: 'ravine_approach'
        } as import('../types').Scenario;
        ensureCampaignLevelsState(game, scenario, [0], 'a');
        game.dnd.campaignLevels!.activeLevelId = 'citadel_l1';
        ensureLevelGenerated(game, scenario, 'citadel_l1', [0], undefined, 'a');
        projectActiveBlueprintMap(game, [0], { '0': 'entry-chamber' });

        const plan: PlayerBeatPlan = {
            movement: { status: 'none' },
            rolls: [],
            doorStates: [{ from: 'entry-chamber', to: 'fake-room', open: true }]
        };
        expect(applyDoorStatesFromBeatPlan(game, plan, [0])).toBe(false);
    });
});

describe('enforceBookkeepingPolicy doorStates', () => {
    it('injects beat plan doorStates when bookkeeping omits them', () => {
        const game = minimalGame();
        const scenario = {
            id: 'sunless-citadel',
            useBlueprintLevels: true,
            startingLevelId: 'ravine_approach'
        } as import('../types').Scenario;
        ensureCampaignLevelsState(game, scenario, [0], 'a');
        game.dnd.campaignLevels!.activeLevelId = 'citadel_l1';
        ensureLevelGenerated(game, scenario, 'citadel_l1', [0], undefined, 'a');
        projectActiveBlueprintMap(game, [0], { '0': 'entry-chamber' });

        const beatPlan: PlayerBeatPlan = {
            movement: { status: 'none' },
            rolls: [],
            doorStates: [{ from: 'entry-chamber', to: 'trapped-corridor', open: true }]
        };
        const diff = parseBookkeepingDiff({ deltas: [], events: [] })!;
        const { diff: next, stats } = enforceBookkeepingPolicy(diff, game, beatPlan);
        expect(stats.mergedBeatPlanDoorStates).toBe(1);
        expect(next.mapUpdate?.doorStates).toEqual([
            { from: 'entry-chamber', to: 'trapped-corridor', open: true }
        ]);
    });

    it('injects inferred doorStates from beat plan movement when bookkeeping omits them', () => {
        const game = minimalGame();
        const scenario = {
            id: 'sunless-citadel',
            useBlueprintLevels: true,
            startingLevelId: 'ravine_approach'
        } as import('../types').Scenario;
        ensureCampaignLevelsState(game, scenario, [0], 'a');
        game.dnd.campaignLevels!.activeLevelId = 'citadel_l1';
        ensureLevelGenerated(game, scenario, 'citadel_l1', [0], undefined, 'a');
        projectActiveBlueprintMap(game, [0], { '0': 'entry-chamber' });

        const beatPlan: PlayerBeatPlan = {
            movement: { steps: ['w'] },
            rolls: []
        };
        const diff = parseBookkeepingDiff({ deltas: [], events: [] })!;
        const { diff: next, stats } = enforceBookkeepingPolicy(diff, game, beatPlan, {
            anchorSlot: 0
        });
        expect(stats.mergedBeatPlanDoorStates).toBe(1);
        expect(next.mapUpdate?.doorStates).toEqual([
            { from: 'entry-chamber', to: 'trapped-corridor', open: true }
        ]);
    });
});
