import { describe, expect, it } from 'vitest';
import { createRematchRecord, isSeatedPlayer, markRematchArrival } from './rematch';
import type { GameRecord } from '#lib/server/storage/types.js';
import type { Player } from '#lib/game/entities/gameTypes.js';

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
            personality: 'Nice'
        });
    }
    return {
        gameId: 'old',
        status: 'COMPLETED',
        players,
        worldConflictState: {
            gameId: 'old',
            regions: [],
            players,
            currentPlayerSlot: 0,
            turnNumber: 8,
            maxTurns: 12,
            moveTimeLimit: 45,
            aiDifficulty: 'Mean',
            endResult: players[0]
        } as unknown as GameRecord['worldConflictState'],
        createdAt: 1,
        lastMoveAt: 2,
        currentPlayerSlot: 0,
        gameType: humans > 1 ? 'MULTIPLAYER' : 'AI',
        pendingConfiguration: {
            playerSlots: players.map(p => ({
                slotIndex: p.slotIndex,
                type: p.isAI ? 'AI' : 'Set',
                name: p.name
            })),
            settings: {
                mapSize: 'Small',
                aiDifficulty: 'Mean',
                maxTurns: 12,
                timeLimit: 45
            }
        }
    };
}

describe('createRematchRecord', () => {
    it('auto-starts single-human rematches and copies settings', () => {
        const rematch = createRematchRecord(completedSource(1, 1), 'new-solo', 100);
        expect(rematch.status).toBe('ACTIVE');
        expect(rematch.worldConflictState.maxTurns).toBe(12);
        expect(rematch.worldConflictState.moveTimeLimit).toBe(45);
        expect(rematch.worldConflictState.aiDifficulty).toBe('Mean');
        expect(rematch.players).toHaveLength(2);
        expect(rematch.worldConflictState.endResult).toBeUndefined();
        expect(rematch.rematchArrivedSlots).toBeUndefined();
    });

    it('keeps multi-human rematches pending with open absent seats', () => {
        const rematch = createRematchRecord(completedSource(2), 'new-duo', 100, 0);
        expect(rematch.status).toBe('PENDING');
        expect(rematch.rematchArrivedSlots).toEqual([]);
        expect(rematch.pendingConfiguration?.settings?.mapSize).toBe('Small');
        expect(rematch.pendingConfiguration?.settings?.aiDifficulty).toBe('Mean');
        expect(rematch.pendingConfiguration?.settings?.maxTurns).toBe(12);
        expect(rematch.pendingConfiguration?.settings?.timeLimit).toBe(45);
        expect(rematch.players.map(p => p.name)).toEqual(['P0']);
        expect(rematch.pendingConfiguration?.playerSlots).toEqual(
            expect.arrayContaining([
                expect.objectContaining({ slotIndex: 0, type: 'Set', name: 'P0' }),
                expect.objectContaining({ slotIndex: 1, type: 'Open', reservedFor: 'P1' })
            ])
        );
    });
});

describe('markRematchArrival', () => {
    it('starts when every named human has arrived', () => {
        const rematch = createRematchRecord(completedSource(2), 'new-duo', 1000, 0);
        expect(rematch.status).toBe('PENDING');

        rematch.players.push({ slotIndex: 1, name: 'P1', color: '#fff', isAI: false });
        const slot = rematch.pendingConfiguration?.playerSlots.find(s => s.slotIndex === 1);
        if (slot) {
            slot.type = 'Set';
            slot.name = 'P1';
        }

        const first = markRematchArrival(rematch, 0, 1001);
        expect(first.started).toBe(false);
        expect(rematch.status).toBe('PENDING');
        expect(rematch.rematchArrivedSlots).toEqual([0]);

        const second = markRematchArrival(rematch, 1, 1002);
        expect(second.started).toBe(true);
        expect(rematch.status).toBe('ACTIVE');
        expect(rematch.worldConflictState.endResult).toBeUndefined();
    });

    it('is idempotent for a slot that already arrived', () => {
        const rematch = createRematchRecord(completedSource(2), 'new-duo', 1000, 0);
        markRematchArrival(rematch, 0, 1001);
        const again = markRematchArrival(rematch, 0, 1002);
        expect(again.started).toBe(false);
        expect(again.alreadyArrived).toBe(true);
        expect(rematch.rematchArrivedSlots).toEqual([0]);
    });
});

describe('isSeatedPlayer', () => {
    it('requires a named seat', () => {
        const game = completedSource(2);
        game.status = 'PENDING';
        game.players[1] = { ...game.players[1], name: '' };
        expect(isSeatedPlayer(game, 0)).toBe(true);
        expect(isSeatedPlayer(game, 1)).toBe(false);
    });
});
