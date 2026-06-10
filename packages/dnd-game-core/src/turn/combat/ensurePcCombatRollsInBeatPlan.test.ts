import { describe, it, expect } from 'vitest';
import { ensurePcCombatRollsInBeatPlan } from './ensurePcCombatRollsInBeatPlan';
import { pcAttackRollCount } from './combatBeatPlanUtils';
import type { GameRecord, Scenario } from '../../types';
import { createStarterSheet } from '../../lifecycle/phases';
import {
    ensureCampaignLevelsState,
    ensureLevelGenerated,
    projectActiveBlueprintMap
} from '../../level/levelState';

function zombieRoomGame(): GameRecord {
    const game: GameRecord = {
        gameId: 'pc-combat-ensure',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 4,
        players: [],
        createdAt: Date.now(),
        dnd: {
            scenarioId: 'sunless-citadel',
            difficulty: 'hard',
            sheets: {
                '0': createStarterSheet(0, 'Barry', 'Barbarian', 'Human')
            },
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
        id: 'zombie-0',
        kind: 'monster',
        roomId: 'entry-chamber',
        label: 'Zombie',
        count: 1,
        entityId: 'zombie'
    });
    levelState.revealState.entityStates['zombie-0'] = 'active';
    return game;
}

describe('ensurePcCombatRollsInBeatPlan', () => {
    it('injects PC attack when user action attacks and plan has no PC rolls', () => {
        const game = zombieRoomGame();
        const { plan, injectedPcAttacks } = ensurePcCombatRollsInBeatPlan(
            game,
            { movement: { status: 'none' }, rolls: [] },
            0,
            [0],
            [
                {
                    id: 'm1',
                    t: Date.now(),
                    authorSlot: 0,
                    kind: 'action',
                    text: 'Attack nearest zombie with greataxe',
                    threadId: 'main'
                }
            ]
        );
        expect(injectedPcAttacks).toBe(1);
        expect(pcAttackRollCount(plan)).toBe(1);
        expect(plan.rolls.some((r) => r.id === 'srv-pc-0-atk' && r.sheetId === '0')).toBe(true);
        expect(plan.rolls.some((r) => r.kind === 'damage' && r.onlyIfRollId === 'srv-pc-0-atk')).toBe(
            true
        );
    });

    it('does not inject when beat plan already has PC attacks', () => {
        const game = zombieRoomGame();
        const { injectedPcAttacks } = ensurePcCombatRollsInBeatPlan(
            game,
            {
                movement: { status: 'none' },
                rolls: [{ id: 'a1', label: 'Swing', kind: 'attack', sheetId: '0', vsAc: 8 }]
            },
            0,
            [0],
            [
                {
                    id: 'm1',
                    t: Date.now(),
                    authorSlot: 0,
                    kind: 'action',
                    text: 'Attack zombie',
                    threadId: 'main'
                }
            ]
        );
        expect(injectedPcAttacks).toBe(0);
    });

    it('injects PC attack when monsters are hidden but player attacks', () => {
        const game = zombieRoomGame();
        const levelState = game.dnd.campaignLevels!.levelsById.citadel_l1!;
        levelState.revealState.entityStates['zombie-0'] = 'hidden';
        const { plan, injectedPcAttacks } = ensurePcCombatRollsInBeatPlan(
            game,
            { movement: { status: 'none' }, rolls: [] },
            0,
            [0],
            [
                {
                    id: 'm1',
                    t: Date.now(),
                    authorSlot: 0,
                    kind: 'action',
                    text: 'fight the creatures until they are dead',
                    threadId: 'main'
                }
            ]
        );
        expect(injectedPcAttacks).toBe(1);
        expect(pcAttackRollCount(plan)).toBe(1);
    });

    it('does not inject without attack intent in user batch', () => {
        const game = zombieRoomGame();
        const { injectedPcAttacks } = ensurePcCombatRollsInBeatPlan(
            game,
            { movement: { status: 'none' }, rolls: [] },
            0,
            [0],
            [
                {
                    id: 'm1',
                    t: Date.now(),
                    authorSlot: 0,
                    kind: 'speech',
                    text: 'Hello zombie',
                    threadId: 'main'
                }
            ]
        );
        expect(injectedPcAttacks).toBe(0);
    });
});
