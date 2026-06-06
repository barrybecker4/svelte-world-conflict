import { describe, expect, it } from 'vitest';
import type { GameRecord } from '../../types';
import { createStarterSheet } from '../../lifecycle/phases';
import type { PlayerBeatPlan } from '../plan/playerBeatPlan';
import {
    enemyAttackDamagePairs,
    isLikelyFleeingBeat,
    pcAttackRollCount,
    pcAttackRollIds,
    requiredEnemyAttackPairs
} from './combatBeatPlanUtils';

function gameAtRoom(roomId: string): GameRecord {
    return {
        gameId: 'g',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 4,
        players: [],
        createdAt: Date.now(),
        dnd: {
            scenarioId: 'sunless-citadel',
            sheets: { '0': createStarterSheet(0, 'A', 'Fighter') },
            log: { compressedSummary: '', recentEvents: [] },
            chatTail: [],
            explorationMap: {
                locations: { [roomId]: { id: roomId, label: 'Room', x: 0, y: 0 } },
                connections: [],
                positions: { '0': roomId },
                exploredBySlot: { '0': [roomId] }
            }
        }
    };
}

const noneMovement = { status: 'none' as const };

describe('isLikelyFleeingBeat', () => {
    it('is false when movement is none', () => {
        const game = gameAtRoom('hall');
        expect(isLikelyFleeingBeat(game, { movement: noneMovement, rolls: [] }, 0)).toBe(false);
    });

    it('is true for level transition', () => {
        const game = gameAtRoom('hall');
        expect(
            isLikelyFleeingBeat(
                game,
                { movement: { levelTransition: { toLevelId: 'l2' } }, rolls: [] },
                0
            )
        ).toBe(true);
    });

    it('is true when destination room differs from current', () => {
        const game = gameAtRoom('hall');
        expect(
            isLikelyFleeingBeat(
                game,
                { movement: { destinationRoomId: 'escape' }, rolls: [] },
                0
            )
        ).toBe(true);
    });
});

describe('pcAttackRollCount', () => {
    it('counts PC attack rolls with sheetId', () => {
        const plan: PlayerBeatPlan = {
            movement: noneMovement,
            rolls: [
                { id: 'a1', label: 'PC', kind: 'attack', sheetId: '0' },
                { id: 'a2', label: 'Monster', kind: 'attack', sheetId: '' },
                { id: 'a3', label: 'PC2', kind: 'attack', sheetId: '1' }
            ]
        };
        expect(pcAttackRollCount(plan)).toBe(2);
        expect(pcAttackRollIds(plan)).toEqual(new Set(['a1', 'a3']));
    });
});

describe('enemyAttackDamagePairs', () => {
    it('counts monster attacks linked to PC damage rolls', () => {
        const plan: PlayerBeatPlan = {
            movement: noneMovement,
            rolls: [
                { id: 'm1', label: 'Bite', kind: 'attack', vsAc: 14 },
                { id: 'd1', label: 'Hurt', kind: 'damage', sheetId: '0', onlyIfRollId: 'm1' },
                { id: 'm2', label: 'Claw', kind: 'attack', vsAc: 14 }
            ]
        };
        expect(enemyAttackDamagePairs(plan)).toBe(1);
    });
});

describe('requiredEnemyAttackPairs', () => {
    it('returns 0 when no monsters', () => {
        expect(requiredEnemyAttackPairs(0, 'hard')).toBe(0);
    });

    it('scales by difficulty', () => {
        expect(requiredEnemyAttackPairs(1, 'easy')).toBe(1);
        expect(requiredEnemyAttackPairs(1, 'medium')).toBe(1);
        expect(requiredEnemyAttackPairs(2, 'medium')).toBe(1);
        expect(requiredEnemyAttackPairs(3, 'medium')).toBe(2);
        expect(requiredEnemyAttackPairs(4, 'medium')).toBe(2);
        expect(requiredEnemyAttackPairs(4, 'hard')).toBe(3);
    });
});
