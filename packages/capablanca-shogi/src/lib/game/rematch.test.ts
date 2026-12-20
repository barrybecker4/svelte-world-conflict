import { describe, expect, it } from 'vitest';
import { createInitialState } from './logic';
import type { GameRecord, Player_ } from './types';
import { createRematchRecord, isSeatedPlayer, markRematchArrival } from './rematch';

function completedSource(overrides: Partial<GameRecord> = {}): GameRecord {
    const now = 1000;
    const players: Player_[] = [
        { slotIndex: 0, name: 'White', color: '#fff', isAI: false },
        { slotIndex: 1, name: 'Black', color: '#000', isAI: false }
    ];
    return {
        gameId: 'old',
        status: 'COMPLETED',
        hostSlotIndex: 0,
        players,
        gameState: { ...createInitialState('old'), phase: 'completed', winner: 0 },
        createdAt: now,
        lastMoveAt: now,
        lastUpdateAt: now,
        currentPlayerSlot: 0,
        ...overrides
    };
}

describe('createRematchRecord', () => {
    it('auto-starts human+AI rematches with a fresh board', () => {
        const rematch = createRematchRecord(
            completedSource({
                players: [
                    { slotIndex: 0, name: 'Host', color: '#fff', isAI: false },
                    { slotIndex: 1, name: 'AI', color: '#000', isAI: true, aiDifficulty: 'hard' }
                ]
            }),
            'new-solo',
            Date.now()
        );
        expect(rematch.status).toBe('ACTIVE');
        expect(rematch.gameState.winner).toBeNull();
        expect(rematch.gameState.gameId).toBe('new-solo');
        expect(rematch.players[1]?.aiDifficulty).toBe('hard');
    });

    it('keeps two-human rematches pending until arrivals', () => {
        const rematch = createRematchRecord(completedSource(), 'new-duo', Date.now());
        expect(rematch.status).toBe('PENDING');
        expect(rematch.rematchArrivedSlots).toEqual([]);
        expect(rematch.players.map(p => p.name)).toEqual(['White', 'Black']);
        expect(rematch.gameState.winner).toBeNull();
    });
});

describe('markRematchArrival', () => {
    it('starts when every named human has arrived', () => {
        const rematch = createRematchRecord(completedSource(), 'new-duo', 1000);
        expect(markRematchArrival(rematch, 0, 1001).started).toBe(false);
        const second = markRematchArrival(rematch, 1, 1002);
        expect(second.started).toBe(true);
        expect(rematch.status).toBe('ACTIVE');
        expect(rematch.gameState.phase).toBe('playing');
    });

    it('is idempotent for a slot that already arrived', () => {
        const rematch = createRematchRecord(completedSource(), 'new-duo', 1000);
        markRematchArrival(rematch, 0, 1001);
        const again = markRematchArrival(rematch, 0, 1002);
        expect(again.alreadyArrived).toBe(true);
        expect(again.started).toBe(false);
    });
});

describe('isSeatedPlayer', () => {
    it('requires a named seat', () => {
        const game = completedSource({
            status: 'PENDING',
            players: [
                { slotIndex: 0, name: 'Host', color: '#fff', isAI: false },
                { slotIndex: 1, name: '', color: '#000', isAI: false }
            ]
        });
        expect(isSeatedPlayer(game, 0)).toBe(true);
        expect(isSeatedPlayer(game, 1)).toBe(false);
    });
});
