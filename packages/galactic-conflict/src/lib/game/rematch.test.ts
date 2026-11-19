import { describe, expect, it } from 'vitest';
import { createRematchRecord } from './rematch';
import type { GameRecord } from '#lib/server/storage/types.js';
import type { GalacticGameStateData, Player } from '#lib/game/entities/gameTypes.js';

function completedSource(humans: number, ai = 0): GameRecord {
    const players: Player[] = [];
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
            difficulty: 'medium'
        });
    }
    const gameState = {
        gameId: 'old',
        status: 'COMPLETED',
        startTime: 1,
        durationMinutes: 7,
        armadaSpeed: 1500,
        productionRate: 3,
        planets: [
            { id: 0, name: 'A', position: { x: 0, y: 0 }, volume: 30, ownerId: 0, ships: 10, resources: 0 },
            { id: 1, name: 'B', position: { x: 1, y: 1 }, volume: 30, ownerId: 1, ships: 10, resources: 0 },
            { id: 2, name: 'N1', position: { x: 2, y: 2 }, volume: 20, ownerId: null, ships: 5, resources: 0 },
            { id: 3, name: 'N2', position: { x: 3, y: 3 }, volume: 20, ownerId: null, ships: 5, resources: 0 },
            { id: 4, name: 'N3', position: { x: 4, y: 4 }, volume: 20, ownerId: null, ships: 5, resources: 0 }
        ],
        players,
        armadas: [],
        eventQueue: [],
        resourcesByPlayer: {},
        recentBattleReplays: [],
        recentReinforcementEvents: [],
        recentConquestEvents: [],
        recentPlayerEliminationEvents: [],
        eliminatedPlayers: [],
        lastUpdateTime: 2
    } as unknown as GalacticGameStateData;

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
        expect(rematch.gameState?.armadaSpeed).toBe(1500);
        expect(rematch.gameState?.durationMinutes).toBe(7);
        expect(rematch.gameState?.productionRate).toBe(3);
        expect(rematch.players).toHaveLength(2);
        expect(rematch.pendingConfiguration).toBeUndefined();
    });

    it('keeps multi-human rematches pending with copied settings', () => {
        const rematch = createRematchRecord(completedSource(2), 'new-duo', 100, 0);
        expect(rematch.status).toBe('PENDING');
        expect(rematch.rematchArrivedSlots).toEqual([]);
        expect(rematch.pendingConfiguration?.settings?.neutralPlanetCount).toBe(3);
        expect(rematch.pendingConfiguration?.settings?.armadaSpeed).toBe(1500);
        expect(rematch.pendingConfiguration?.settings?.gameDuration).toBe(7);
        expect(rematch.pendingConfiguration?.settings?.productionRate).toBe(3);
        expect(rematch.players.map(p => p.name)).toEqual(['P0']);
        expect(rematch.pendingConfiguration?.playerSlots).toEqual(
            expect.arrayContaining([
                expect.objectContaining({ slotIndex: 0, type: 'Set', name: 'P0' }),
                expect.objectContaining({ slotIndex: 1, type: 'Open' })
            ])
        );
    });
});
