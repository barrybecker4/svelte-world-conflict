import { describe, it, expect } from 'vitest';
import { ensureCombatMechanicsInBeatPlan } from './ensureCombatMechanicsInBeatPlan';
import type { GameRecord } from '../types';
import { createStarterSheet } from '../lifecycle/phases';
import {
    ensureCampaignLevelsState,
    ensureLevelGenerated,
    projectActiveBlueprintMap
} from '../level/levelState';
import type { ChatMessage } from '../types';

function zombieRoomGame(): GameRecord {
    const game: GameRecord = {
        gameId: 'combat-ensure',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 4,
        players: [],
        createdAt: Date.now(),
        dnd: {
            scenarioId: 'sunless-citadel',
            difficulty: 'hard',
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
    const levelState = game.dnd.campaignLevels!.levelsById.citadel_l1!;
    levelState.blueprint.entities.push({
        id: 'zombie-0',
        kind: 'monster',
        roomId: 'entry-chamber',
        label: 'Zombie',
        count: 1,
        entityId: 'zombie'
    });
    levelState.blueprint.entities.push({
        id: 'zombie-1',
        kind: 'monster',
        roomId: 'entry-chamber',
        label: 'Zombie',
        count: 1,
        entityId: 'zombie'
    });
    levelState.revealState.entityStates['zombie-0'] = 'active';
    levelState.revealState.entityStates['zombie-1'] = 'active';
    return game;
}

function actionMessage(text: string): ChatMessage {
    return {
        id: 'm1',
        t: Date.now(),
        authorSlot: 0,
        kind: 'action',
        text,
        threadId: 'main'
    };
}

describe('ensureCombatMechanicsInBeatPlan', () => {
    it('injects enemy attacks when player plays dead with empty beat plan', () => {
        const game = zombieRoomGame();
        const { plan, injectedEnemyAttacks, strippedPcAttacks } = ensureCombatMechanicsInBeatPlan(
            game,
            { movement: { status: 'none' }, rolls: [] },
            0,
            'hard',
            [0],
            [actionMessage('lie down and play dead')]
        );
        expect(injectedEnemyAttacks).toBeGreaterThanOrEqual(1);
        expect(strippedPcAttacks).toBe(0);
        expect(plan.rolls.some((r) => r.kind === 'attack' && !r.sheetId)).toBe(true);
        expect(
            plan.rolls.some((r) => r.kind === 'damage' && r.sheetId === '0' && r.onlyIfRollId)
        ).toBe(true);
    });

    it('strips LLM-planned PC attacks when player is passive', () => {
        const game = zombieRoomGame();
        const { plan, strippedPcAttacks, strippedDefeatedEntities } =
            ensureCombatMechanicsInBeatPlan(
                game,
                {
                    movement: { status: 'none' },
                    rolls: [
                        { id: 'a1', label: 'Punch', kind: 'attack', sheetId: '0', vsAc: 8 },
                        { id: 'd1', label: 'Damage', kind: 'damage', expression: '1d4', onlyIfRollId: 'a1' }
                    ],
                    defeatedEntities: ['zombie-0', 'zombie-1']
                },
                0,
                'hard',
                [0],
                [actionMessage('stand there and take it')]
            );
        expect(strippedPcAttacks).toBe(1);
        expect(strippedDefeatedEntities).toBe(2);
        expect(plan.rolls.every((r) => r.sheetId !== '0' || r.kind === 'damage')).toBe(true);
        expect(plan.defeatedEntities).toBeUndefined();
    });

    it('keeps PC attacks when player requests offense', () => {
        const game = zombieRoomGame();
        const { plan, strippedPcAttacks } = ensureCombatMechanicsInBeatPlan(
            game,
            {
                movement: { status: 'none' },
                rolls: [{ id: 'a1', label: 'Stab', kind: 'attack', sheetId: '0', vsAc: 8 }]
            },
            0,
            'hard',
            [0],
            [actionMessage('stab the nearest zombie')]
        );
        expect(strippedPcAttacks).toBe(0);
        expect(plan.rolls.some((r) => r.id === 'a1')).toBe(true);
    });
});
