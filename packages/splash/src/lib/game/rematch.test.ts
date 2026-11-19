import { describe, expect, it } from 'vitest';
import { createRematchRecord } from './rematch';
import type { GameRecord } from '#lib/server/storage/types.js';
import type { SplashState } from '#lib/game/entities/gameTypes.js';

function completedSource(humans: number, ai = 0): GameRecord {
    const players = [];
    for (let i = 0; i < humans; i++) {
        players.push({
            slotIndex: i,
            name: `P${i}`,
            color: '#fff',
            isAI: false,
            stealVolume: 10,
            ownDrained: 2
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
            stealVolume: 0,
            ownDrained: 0
        });
    }
    const gameState = {
        gameId: 'old',
        phase: 'finished',
        settings: {
            matchMinutes: 3,
            renderMethod: 'splat-threshold',
            powerRegenPerSec: 12,
            spawnSpeed: 1.5,
            viscosity: 0.5,
            maxParticles: 4000,
            gridN: 80
        },
        players
    } as SplashState;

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
        expect(rematch.gameState?.settings.matchMinutes).toBe(3);
        expect(rematch.gameState?.settings.spawnSpeed).toBe(1.5);
        expect(rematch.gameState?.settings.viscosity).toBe(0.5);
        expect(rematch.gameState?.settings.renderMethod).toBe('splat-threshold');
        expect(rematch.players).toHaveLength(2);
        expect(rematch.players[0]?.stealVolume).toBe(0);
        expect(rematch.pendingConfiguration).toBeUndefined();
    });

    it('keeps multi-human rematches pending with copied settings', () => {
        const rematch = createRematchRecord(completedSource(2), 'new-duo', 100, 0);
        expect(rematch.status).toBe('PENDING');
        expect(rematch.rematchArrivedSlots).toEqual([]);
        expect(rematch.pendingConfiguration?.settings.matchMinutes).toBe(3);
        expect(rematch.pendingConfiguration?.settings.viscosity).toBe(0.5);
        expect(rematch.pendingConfiguration?.settings.maxParticles).toBe(4000);
        expect(rematch.players.map(p => p.name)).toEqual(['P0']);
        expect(rematch.pendingConfiguration?.playerSlots).toEqual(
            expect.arrayContaining([
                expect.objectContaining({ slotIndex: 0, type: 'Set', name: 'P0' }),
                expect.objectContaining({ slotIndex: 1, type: 'Open' })
            ])
        );
    });
});
