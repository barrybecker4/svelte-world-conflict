import { describe, expect, it } from 'vitest';
import type { GameRecord } from '@dnd/game-core/types';
import { mergeWorkerStateIntoGame } from './mergeWorkerState';

function gameWithLevel(activeLevelId: string, roomId: string, lastUpdateAt: number): GameRecord {
    return {
        gameId: 'merge-test',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 1,
        players: [{ slotIndex: 0, name: 'Bari', color: '#f00' }],
        lastUpdateAt,
        dnd: {
            scenarioId: 'sunless-citadel',
            sheets: {},
            log: { compressedSummary: '', recentEvents: [] },
            chatTail: [],
            campaignLevels: { activeLevelId, mode: 'blueprint', levelsById: {} },
            explorationMap: {
                blueprintLevelId: activeLevelId,
                locations: { [roomId]: { id: roomId, label: roomId, x: 0, y: 0 } },
                connections: [],
                positions: { '0': roomId },
                exploredBySlot: { '0': [roomId] }
            }
        },
        createdAt: Date.now()
    };
}

describe('mergeWorkerStateIntoGame', () => {
    it('keeps local campaignLevels and map together after version conflict', () => {
        const fresh = gameWithLevel('citadel_l1', 'entry-chamber', 5000);
        const local = gameWithLevel('ravine_approach', 'ravine-stairs', 4000);
        const merged = mergeWorkerStateIntoGame(fresh, local);
        expect(merged.dnd.campaignLevels?.activeLevelId).toBe('ravine_approach');
        expect(merged.dnd.explorationMap?.positions['0']).toBe('ravine-stairs');
        expect(merged.lastUpdateAt).toBe(5000);
    });
});
