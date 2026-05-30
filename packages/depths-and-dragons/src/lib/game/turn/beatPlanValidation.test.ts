import { describe, it, expect } from 'vitest';
import type { GameRecord } from '../types';
import { createStarterSheet } from '../lifecycle/phases';
import {
    ensureCampaignLevelsState,
    ensureLevelGenerated,
    projectActiveBlueprintMap
} from '../level/levelState';
import { validateBeatPlan } from './beatPlanValidation';
import type { PlayerBeatPlan } from './playerBeatPlan';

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

describe('validateBeatPlan', () => {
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
});
