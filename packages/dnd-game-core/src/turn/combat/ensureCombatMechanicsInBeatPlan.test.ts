import { describe, it, expect } from 'vitest';
import { ensureCombatMechanicsInBeatPlan } from './ensureCombatMechanicsInBeatPlan';
import type { GameRecord } from '../../types';
import { createStarterSheet } from '../../lifecycle/phases';
import {
    ensureCampaignLevelsState,
    ensureLevelGenerated,
    projectActiveBlueprintMap
} from '../../level/levelState';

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

describe('ensureCombatMechanicsInBeatPlan', () => {
    it('injects enemy attacks when beat plan has no rolls in combat', () => {
        const game = zombieRoomGame();
        const { plan, injectedEnemyAttacks } = ensureCombatMechanicsInBeatPlan(
            game,
            { movement: { status: 'none' }, rolls: [] },
            0,
            'hard',
            [0]
        );
        expect(injectedEnemyAttacks).toBeGreaterThanOrEqual(1);
        expect(plan.rolls.some((r) => r.kind === 'attack' && !r.sheetId)).toBe(true);
        expect(
            plan.rolls.some((r) => r.kind === 'damage' && r.sheetId === '0' && r.onlyIfRollId)
        ).toBe(true);
    });

    it('does not strip PC attacks from beat plan — beat plan is authoritative', () => {
        const game = zombieRoomGame();
        const { plan, injectedEnemyAttacks } = ensureCombatMechanicsInBeatPlan(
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
            [0]
        );
        expect(injectedEnemyAttacks).toBeGreaterThanOrEqual(0);
        expect(plan.rolls.some((r) => r.id === 'a1')).toBe(true);
        expect(plan.defeatedEntities).toEqual(['zombie-0', 'zombie-1']);
    });

    it('keeps PC attacks from beat plan unchanged', () => {
        const game = zombieRoomGame();
        const { plan } = ensureCombatMechanicsInBeatPlan(
            game,
            {
                movement: { status: 'none' },
                rolls: [{ id: 'a1', label: 'Stab', kind: 'attack', sheetId: '0', vsAc: 8 }]
            },
            0,
            'hard',
            [0]
        );
        expect(plan.rolls.some((r) => r.id === 'a1')).toBe(true);
    });

    it('injects enemy attack+damage when only a map presence hostile is in the room', () => {
        const game = zombieRoomGame();
        game.dnd.difficulty = 'medium';
        game.dnd.explorationMap = {
            locations: { pool: { id: 'pool', label: 'Pool', x: 0, y: 0 } },
            connections: [],
            positions: { '0': 'pool' },
            exploredBySlot: { '0': ['pool'] },
            presences: {
                pool: [{ entityId: 'dragon', label: 'Dragon', count: 1 }]
            }
        };
        game.dnd.campaignLevels = undefined;

        const { plan, injectedEnemyAttacks } = ensureCombatMechanicsInBeatPlan(
            game,
            { movement: { status: 'none' }, rolls: [] },
            0,
            'medium',
            [0]
        );
        expect(injectedEnemyAttacks).toBe(1);
        expect(plan.rolls.some((r) => r.kind === 'damage' && r.sheetId === '0')).toBe(true);
        expect(plan.rolls.some((r) => r.label.toLowerCase().includes('fire'))).toBe(true);
    });

    it('injects one enemy attack+damage pair on easy when monsters are active', () => {
        const game = zombieRoomGame();
        game.dnd.difficulty = 'easy';
        const { plan, injectedEnemyAttacks } = ensureCombatMechanicsInBeatPlan(
            game,
            { movement: { status: 'none' }, rolls: [] },
            0,
            'easy',
            [0]
        );
        expect(injectedEnemyAttacks).toBe(1);
        expect(plan.rolls.some((r) => r.kind === 'damage' && r.sheetId === '0')).toBe(true);
    });
});
