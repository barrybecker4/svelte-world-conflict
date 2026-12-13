import { describe, expect, it } from 'vitest';
import { canStartSnakeGame, createRematchRecord } from './rematch';
import type { GameRecord } from '#lib/server/storage/types.js';
import type { Player, SnakeState } from '#lib/game/entities/gameTypes.js';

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
            difficulty: 'medium' as const
        });
    }
    const gameState = {
        gameId: 'old',
        phase: 'finished',
        gameplaySettings: {
            boardPreset: 'medium',
            arenaWidth: 800,
            arenaHeight: 600,
            speedUnitsPerSec: 50,
            snakeThickness: 10,
            growthPerFood: 1.5,
            turnAngleDegrees: 30,
            foodCount: 3,
            foodKind: 'rat',
            wrapBoard: true,
            headOnMode: 'longerWins',
            totalRounds: 5
        },
        players
    } as unknown as SnakeState;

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
        expect(rematch.gameState?.gameplaySettings.wrapBoard).toBe(true);
        expect(rematch.gameState?.gameplaySettings.foodKind).toBe('rat');
        expect(rematch.gameState?.gameplaySettings.totalRounds).toBe(5);
        expect(rematch.players).toHaveLength(2);
        expect(rematch.pendingConfiguration).toBeUndefined();
    });

    it('keeps multi-human rematches pending with open seats for absent peers', () => {
        const rematch = createRematchRecord(completedSource(2), 'new-duo', 100, 0);
        expect(rematch.status).toBe('PENDING');
        expect(rematch.rematchArrivedSlots).toEqual([]);
        expect(rematch.pendingConfiguration?.settings.boardPreset).toBe('medium');
        expect(rematch.pendingConfiguration?.settings.speed).toBe(5);
        expect(rematch.pendingConfiguration?.settings.wrapBoard).toBe(true);
        expect(rematch.pendingConfiguration?.settings.foodKind).toBe('rat');
        expect(rematch.players.map(p => p.name)).toEqual(['P0']);
        expect(rematch.pendingConfiguration?.playerSlots).toEqual(
            expect.arrayContaining([
                expect.objectContaining({ slotIndex: 0, type: 'Set', name: 'P0' }),
                expect.objectContaining({ slotIndex: 1, type: 'Open', reservedFor: 'P1' })
            ])
        );
    });
});

describe('rematch seats and early start (#480)', () => {
    it('reserves each absent player seat so slot order and colours stay stable', () => {
        const rematch = createRematchRecord(completedSource(3), 'new', 10, 2);
        const slots = rematch.pendingConfiguration!.playerSlots;
        expect(slots.find(s => s.slotIndex === 0)).toMatchObject({ type: 'Open', reservedFor: 'P0' });
        expect(slots.find(s => s.slotIndex === 1)).toMatchObject({ type: 'Open', reservedFor: 'P1' });
        expect(slots.find(s => s.slotIndex === 2)).toMatchObject({ type: 'Set', name: 'P2' });
        expect(rematch.players.map(p => p.color)).toEqual(['#fff']);
    });

    it('lets any seated human start a rematch early', () => {
        const rematch = createRematchRecord(completedSource(3), 'new', 10, 2);
        expect(canStartSnakeGame(rematch, 2)).toBe(true);
        expect(canStartSnakeGame(rematch, 0)).toBe(false);
    });

    it('keeps normal games host-only', () => {
        const game = {
            players: [
                { slotIndex: 0, isAI: false },
                { slotIndex: 1, isAI: false },
                { slotIndex: 2, isAI: true }
            ]
        };
        expect(canStartSnakeGame(game, 0)).toBe(true);
        expect(canStartSnakeGame(game, 1)).toBe(false);
        expect(canStartSnakeGame(game, 2)).toBe(false);
        expect(canStartSnakeGame(game, null)).toBe(false);
    });
});
