import { describe, expect, it } from 'vitest';
import { canStartWebHockeyGame, createRematchRecord } from './rematch';
import type { GameRecord } from '#lib/server/storage/types.js';
import type { Player, WebHockeyState } from '#lib/game/entities/gameTypes.js';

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
        tableSize: players.length,
        gameplaySettings: { scoreTo: 5, puckFriction: 'low' },
        players
    } as unknown as WebHockeyState;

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
                expect.objectContaining({ slotIndex: 1, type: 'Open', reservedFor: 'P1' })
            ])
        );
    });
});

describe('rematch seats and early start (#293)', () => {
    it('reserves each absent player seat for that player so slot order is kept', () => {
        const rematch = createRematchRecord(completedSource(3), 'new', 10, 2);
        const slots = rematch.pendingConfiguration!.playerSlots;
        expect(slots.find(s => s.slotIndex === 0)).toMatchObject({ type: 'Open', reservedFor: 'P0' });
        expect(slots.find(s => s.slotIndex === 1)).toMatchObject({ type: 'Open', reservedFor: 'P1' });
        expect(slots.find(s => s.slotIndex === 2)).toMatchObject({ type: 'Set', name: 'P2' });
    });

    it('lets any seated human start a rematch early', () => {
        const rematch = createRematchRecord(completedSource(3), 'new', 10, 2);
        expect(canStartWebHockeyGame(rematch, 2)).toBe(true);
        expect(canStartWebHockeyGame(rematch, 0)).toBe(false);
    });

    it('keeps normal games host-only', () => {
        const game = {
            players: [
                { slotIndex: 0, isAI: false },
                { slotIndex: 1, isAI: false },
                { slotIndex: 2, isAI: true }
            ]
        };
        expect(canStartWebHockeyGame(game, 0)).toBe(true);
        expect(canStartWebHockeyGame(game, 1)).toBe(false);
        expect(canStartWebHockeyGame(game, 2)).toBe(false);
        expect(canStartWebHockeyGame(game, null)).toBe(false);
    });
});
