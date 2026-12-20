import { describe, expect, it } from 'vitest';
import { createRematchRecord, isSeatedPlayer, markRematchArrival } from './rematch';
import type { GameRecord, Player } from '#lib/game/entities/gameTypes.js';
import { normalizeGameSettings } from '#lib/game/utils/normalizeGameSettings.js';

function completedSource(humans: number, ai = 0): GameRecord {
    const players: Player[] = [];
    for (let i = 0; i < humans; i++) {
        players.push({
            slotIndex: i,
            name: `P${i}`,
            color: '#fff',
            isAI: false,
            token: 'star-4'
        });
    }
    for (let i = 0; i < ai; i++) {
        const slot = humans + i;
        players.push({
            slotIndex: slot,
            name: `Bot${i}`,
            color: '#aaa',
            isAI: true,
            token: 'rocket',
            difficulty: 'hard'
        });
    }
    const settings = normalizeGameSettings({ randomTurnOrder: false, hyperwarpPassingAmount: 250 });
    return {
        gameId: 'old',
        status: 'COMPLETED',
        players,
        createdAt: 1,
        lastUpdateAt: 2,
        gameType: 'MULTIPLAYER',
        pendingConfiguration: {
            playerSlots: players.map(p => ({
                slotIndex: p.slotIndex,
                type: p.isAI ? 'AI' : 'Set',
                name: p.name
            })),
            settings
        },
        gameState: {
            gameId: 'old',
            status: 'COMPLETED',
            players,
            settings
        } as GameRecord['gameState']
    };
}

describe('createRematchRecord', () => {
    it('auto-starts single-human rematches and copies settings', () => {
        const rematch = createRematchRecord(completedSource(1, 1), 'new-solo', 100);
        expect(rematch.status).toBe('ACTIVE');
        expect(rematch.gameState?.settings.hyperwarpPassingAmount).toBe(250);
        expect(rematch.gameState?.settings.randomTurnOrder).toBe(false);
        expect(rematch.players).toHaveLength(2);
        expect(rematch.rematchArrivedSlots).toBeUndefined();
    });

    it('keeps multi-human rematches pending with open absent seats', () => {
        const rematch = createRematchRecord(completedSource(2), 'new-duo', 100, 0);
        expect(rematch.status).toBe('PENDING');
        expect(rematch.rematchArrivedSlots).toEqual([]);
        expect(rematch.pendingConfiguration?.settings?.hyperwarpPassingAmount).toBe(250);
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
        rematch.players.push({
            slotIndex: 1,
            name: 'P1',
            color: '#fff',
            isAI: false,
            token: 'star-5'
        });
        const slot = rematch.pendingConfiguration?.playerSlots.find(s => s.slotIndex === 1);
        if (slot) {
            slot.type = 'Set';
            slot.name = 'P1';
        }
        expect(markRematchArrival(rematch, 0, 1001).started).toBe(false);
        const second = markRematchArrival(rematch, 1, 1002);
        expect(second.started).toBe(true);
        expect(rematch.status).toBe('ACTIVE');
        expect(rematch.gameState?.status).toBe('ACTIVE');
    });

    it('is idempotent for a slot that already arrived', () => {
        const rematch = createRematchRecord(completedSource(2), 'new-duo', 1000, 0);
        markRematchArrival(rematch, 0, 1001);
        const again = markRematchArrival(rematch, 0, 1002);
        expect(again.alreadyArrived).toBe(true);
        expect(again.started).toBe(false);
    });
});

describe('isSeatedPlayer', () => {
    it('requires a named seat', () => {
        const game = completedSource(2);
        game.status = 'PENDING';
        game.players[1] = { ...game.players[1]!, name: '' };
        expect(isSeatedPlayer(game, 0)).toBe(true);
        expect(isSeatedPlayer(game, 1)).toBe(false);
    });
});
