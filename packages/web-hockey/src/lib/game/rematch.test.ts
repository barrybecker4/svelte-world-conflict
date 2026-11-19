import { describe, expect, it } from 'vitest';
import { createRematchRecord } from './rematch';
import type { GameRecord } from '#lib/server/storage/types.js';
import type { WebHockeyState } from '#lib/game/entities/gameTypes.js';

function completedSource(humans: number, ai = 0): GameRecord {
    const players = [];
    for (let i = 0; i < humans; i++) {
        players.push({
            slotIndex: i,
            name: `P${i}`,
            color: '#fff',
            isAI: false
        });
    }
    for (let i = 0; i < ai; i++) {
        const slot = humans + i;
        players.push({
            slotIndex: slot,
            name: `Bot${i}`,
            color: '#aaa',
            isAI: true,
            difficulty: 'medium' as const
        });
    }
    const gameState = {
        gameId: 'old',
        phase: 'finished',
        tableSize: players.length,
        gameplaySettings: { scoreTo: 5, puckFriction: 'low' },
        players
    } as WebHockeyState;

    return {
        gameId: 'old',
        status: 'COMPLETED',
        players,
        gameState,
        createdAt: 1,
        lastUpdateAt: 2,
        gameType: 'MULTIPLAYER'
    };
}

describe('createRematchRecord', () => {
    it('auto-starts single-human rematches', () => {
        const rematch = createRematchRecord(completedSource(1, 1), 'new-solo', 100);
        expect(rematch.status).toBe('ACTIVE');
        expect(rematch.gameState?.tableSize).toBe(2);
        expect(rematch.gameState?.gameplaySettings.scoreTo).toBe(5);
        expect(rematch.gameState?.gameplaySettings.puckFriction).toBe('low');
        expect(rematch.players).toHaveLength(2);
        expect(rematch.pendingConfiguration).toBeUndefined();
    });

    it('keeps multi-human rematches pending with copied settings', () => {
        const rematch = createRematchRecord(completedSource(2), 'new-duo', 100, 0);
        expect(rematch.status).toBe('PENDING');
        expect(rematch.rematchArrivedSlots).toEqual([]);
        expect(rematch.pendingConfiguration?.settings.tableSize).toBe(2);
        expect(rematch.pendingConfiguration?.settings.scoreTo).toBe(5);
        expect(rematch.pendingConfiguration?.settings.puckFriction).toBe('low');
        expect(rematch.players.map(p => p.name)).toEqual(['P0']);
        expect(rematch.pendingConfiguration?.playerSlots).toEqual(
            expect.arrayContaining([
                expect.objectContaining({ slotIndex: 0, type: 'Set', name: 'P0' }),
                expect.objectContaining({ slotIndex: 1, type: 'Open' })
            ])
        );
    });
});
