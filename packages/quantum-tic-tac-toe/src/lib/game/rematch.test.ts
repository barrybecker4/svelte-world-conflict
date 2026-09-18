import { describe, expect, it } from 'vitest';
import { createInitialState } from './logic';
import { PLAYER_COLORS } from './constants';
import type { GameRecord, Player } from './types';
import { createRematchRecord, isSeatedPlayer, markRematchArrival } from './rematch';

function completedSource(overrides: Partial<GameRecord> = {}): GameRecord {
    const now = 1000;
    const players: Player[] = [
        { slotIndex: 0, name: 'Host', color: PLAYER_COLORS[0], isAI: false },
        { slotIndex: 1, name: 'Guest', color: PLAYER_COLORS[1], isAI: false }
    ];
    return {
        gameId: 'old',
        status: 'COMPLETED',
        hostSlotIndex: 0,
        players,
        quantumState: {
            ...createInitialState('old'),
            phase: 'completed',
            winner: 0
        },
        createdAt: now,
        lastMoveAt: now,
        lastUpdateAt: now,
        currentPlayerSlot: 0,
        ...overrides
    };
}

describe('createRematchRecord', () => {
    it('auto-starts human+AI rematches', () => {
        const source = completedSource({
            players: [
                { slotIndex: 0, name: 'Host', color: PLAYER_COLORS[0], isAI: false },
                {
                    slotIndex: 1,
                    name: 'AI (Medium)',
                    color: PLAYER_COLORS[1],
                    isAI: true,
                    aiDifficulty: 'medium'
                }
            ]
        });
        const rematch = createRematchRecord(source, 'new-solo', Date.now());
        expect(rematch.status).toBe('ACTIVE');
        expect(rematch.players[0]?.name).toBe('Host');
        expect(rematch.players[1]?.isAI).toBe(true);
        expect(rematch.players[1]?.aiDifficulty).toBe('medium');
        expect(rematch.hostSlotIndex).toBe(0);
        expect(rematch.quantumState.winner).toBeNull();
        expect(rematch.quantumState.gameId).toBe('new-solo');
    });

    it('keeps two-human rematches pending until arrivals', () => {
        const rematch = createRematchRecord(completedSource(), 'new-duo', Date.now());
        expect(rematch.status).toBe('PENDING');
        expect(rematch.rematchArrivedSlots).toEqual([]);
        expect(rematch.players.map(p => p.name)).toEqual(['Host', 'Guest']);
        expect(rematch.quantumState.phase).toBe('playing');
        expect(rematch.quantumState.winner).toBeNull();
    });

    it('preserves hostSlotIndex from source', () => {
        const rematch = createRematchRecord(
            completedSource({ hostSlotIndex: 1 }),
            'new-host',
            Date.now()
        );
        expect(rematch.hostSlotIndex).toBe(1);
    });
});

describe('markRematchArrival', () => {
    it('starts when every named human has arrived', () => {
        const rematch = createRematchRecord(completedSource(), 'new-duo', 1000);
        expect(rematch.status).toBe('PENDING');

        const first = markRematchArrival(rematch, 0, 1001);
        expect(first.started).toBe(false);
        expect(rematch.status).toBe('PENDING');
        expect(rematch.rematchArrivedSlots).toEqual([0]);

        const second = markRematchArrival(rematch, 1, 1002);
        expect(second.started).toBe(true);
        expect(rematch.status).toBe('ACTIVE');
        expect(rematch.quantumState.winner).toBeNull();
    });

    it('is idempotent for a slot that already arrived', () => {
        const rematch = createRematchRecord(completedSource(), 'new-duo', 1000);
        markRematchArrival(rematch, 0, 1001);
        const again = markRematchArrival(rematch, 0, 1002);
        expect(again.started).toBe(false);
        expect(again.alreadyArrived).toBe(true);
        expect(rematch.rematchArrivedSlots).toEqual([0]);
    });
});

describe('isSeatedPlayer', () => {
    it('requires a named seat', () => {
        const game = completedSource({
            status: 'PENDING',
            players: [
                { slotIndex: 0, name: 'Host', color: PLAYER_COLORS[0], isAI: false },
                { slotIndex: 1, name: '', color: PLAYER_COLORS[1], isAI: false }
            ],
            quantumState: createInitialState('g')
        });
        expect(isSeatedPlayer(game, 0)).toBe(true);
        expect(isSeatedPlayer(game, 1)).toBe(false);
    });
});
