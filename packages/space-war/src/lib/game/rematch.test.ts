import { describe, expect, it } from 'vitest';
import { createRematchRecord } from './rematch';
import type { GameRecord } from '#lib/server/storage/types.js';
import type { SpaceWarState } from '#lib/game/entities/gameTypes.js';

function completedSource(humans: number, ai = 0): GameRecord {
    const players = [];
    for (let i = 0; i < humans; i++) {
        players.push({
            slotIndex: i,
            name: `P${i}`,
            color: '#fff',
            isAI: false,
            kills: 3,
            deaths: 1
        });
    }
    for (let i = 0; i < ai; i++) {
        const slot = humans + i;
        players.push({
            slotIndex: slot,
            name: `Bot${i}`,
            color: '#aaa',
            isAI: true,
            difficulty: 'medium' as const,
            kills: 0,
            deaths: 0
        });
    }
    const gameState = {
        gameId: 'old',
        phase: 'finished',
        gameplaySettings: {
            planetCount: 8,
            worldWidth: 6000,
            worldHeight: 5000,
            gravityMultiplier: 1.2,
            phaserRange: 400,
            shipMaxSpeed: 12,
            shipThrustAccel: 0.5,
            respawnDelaySec: 4,
            matchMinutes: 5
        },
        players
    } as SpaceWarState;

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
        expect(rematch.gameState?.gameplaySettings.planetCount).toBe(8);
        expect(rematch.gameState?.gameplaySettings.matchMinutes).toBe(5);
        expect(rematch.players).toHaveLength(2);
        expect(rematch.pendingConfiguration).toBeUndefined();
    });

    it('keeps multi-human rematches pending with copied settings', () => {
        const rematch = createRematchRecord(completedSource(2), 'new-duo', 100, 0);
        expect(rematch.status).toBe('PENDING');
        expect(rematch.rematchArrivedSlots).toEqual([]);
        expect(rematch.pendingConfiguration?.settings.planetCount).toBe(8);
        expect(rematch.pendingConfiguration?.settings.gravityMultiplier).toBe(1.2);
        expect(rematch.players.map(p => p.name)).toEqual(['P0']);
        expect(rematch.players.every(p => p.kills === 0 && p.deaths === 0)).toBe(true);
        expect(rematch.pendingConfiguration?.playerSlots).toEqual(
            expect.arrayContaining([
                expect.objectContaining({ slotIndex: 0, type: 'Set', name: 'P0' }),
                expect.objectContaining({ slotIndex: 1, type: 'Open' })
            ])
        );
    });
});
