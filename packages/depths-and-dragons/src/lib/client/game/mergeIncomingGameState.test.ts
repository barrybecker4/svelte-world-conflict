import { describe, expect, it } from 'vitest';
import type { GameRecord, PendingLevelUp } from '@dnd/game-core/types';
import { mergeGameWhenIdle } from './mergeIncomingGameState';

function game(lastUpdateAt: number): GameRecord {
    return {
        gameId: 'g1',
        status: 'ACTIVE',
        lastUpdateAt,
        players: [{ name: 'A', isAI: false }],
        dnd: {
            scenarioId: 'test',
            chatTail: [],
            sheets: {
                '0': {
                    ownerSlot: 0,
                    name: 'A',
                    level: 1,
                    xp: 250,
                    class: 'Fighter',
                    race: 'Human',
                    hp: { current: 10, max: 10 }
                } as GameRecord['dnd']['sheets'][string]
            },
            log: { recentEvents: [] }
        }
    } as GameRecord;
}

const pending: PendingLevelUp = {
    targetLevel: 2,
    fromLevel: 1,
    steps: ['hp'],
    completedSteps: [],
    createdAt: 1
};

describe('mergeGameWhenIdle', () => {
    it('keeps pendingLevelUps from prev when incoming poll omits them', () => {
        const prev = game(2000);
        prev.dnd.pendingLevelUps = { '0': pending };
        prev.dnd.sheets['0']!.xp = 300;

        const incoming = game(1500);
        incoming.dnd.sheets['0']!.xp = 250;

        const result = mergeGameWhenIdle(prev, incoming, 0);
        expect(result.game.dnd.pendingLevelUps?.['0']?.targetLevel).toBe(2);
    });

    it('prefers incoming sheets when pending level-ups exist on prev', () => {
        const prev = game(1000);
        prev.dnd.pendingLevelUps = { '0': pending };

        const incoming = game(2000);
        incoming.dnd.sheets['0']!.xp = 300;

        const result = mergeGameWhenIdle(prev, incoming, 0);
        expect(result.game.dnd.sheets['0']?.xp).toBe(300);
        expect(result.game.dnd.pendingLevelUps?.['0']?.targetLevel).toBe(2);
    });
});
