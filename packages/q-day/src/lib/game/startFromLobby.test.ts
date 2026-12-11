import { describe, expect, it } from 'vitest';
import { createInitialState } from './logic';
import {
    activateGameFromLobby,
    canHostStart,
    canStartAnyway,
    hasOpenSeats,
    tryActivateWhenFull
} from './startFromLobby';
import type { GameRecord } from './types';

function pendingGame(overrides?: Partial<GameRecord>): GameRecord {
    return {
        gameId: 'qd-test',
        status: 'PENDING',
        hostSlotIndex: 0,
        players: [
            { slotIndex: 0, name: 'Host', color: '#0d9488', isAI: false },
            { slotIndex: 1, name: '', color: '#2563eb', isAI: false }
        ],
        qDayState: createInitialState('qd-test', 42),
        createdAt: 1,
        lastMoveAt: 1,
        lastUpdateAt: 1,
        currentPlayerSlot: 0,
        ...overrides
    };
}

describe('startFromLobby', () => {
    it('does not activate while open seats remain', () => {
        const game = pendingGame();
        expect(hasOpenSeats(game)).toBe(true);
        expect(tryActivateWhenFull(game, 10)).toBe(false);
        expect(game.status).toBe('PENDING');
    });

    it('tryActivateWhenFull still activates a full roster (host Start uses activateGameFromLobby instead)', () => {
        const game = pendingGame({
            players: [
                { slotIndex: 0, name: 'Host', color: '#0d9488', isAI: false },
                { slotIndex: 1, name: 'Joiner', color: '#2563eb', isAI: false }
            ]
        });
        expect(canHostStart(game)).toBe(true);
        expect(tryActivateWhenFull(game, 20)).toBe(true);
        expect(game.status).toBe('ACTIVE');
        expect(game.qDayState.seats).toHaveLength(2);
        expect(game.qDayState.phase).toBe('planning');
    });

    it('fills empty seats with AI on startAnyway path', () => {
        const game = pendingGame();
        expect(canStartAnyway(game)).toBe(true);
        activateGameFromLobby(game, 30);
        expect(game.status).toBe('ACTIVE');
        expect(game.players.every(player => player.name)).toBe(true);
        expect(game.players.some(player => player.isAI)).toBe(true);
        expect(game.qDayState.seats.some(seat => seat.isAI)).toBe(true);
    });

    it('preserves difficulty when activating from lobby', () => {
        const game = pendingGame({
            qDayState: createInitialState('qd-test', 42, undefined, { difficulty: 'hard' })
        });
        activateGameFromLobby(game, 40);
        expect(game.qDayState.difficulty).toBe('hard');
        expect(game.qDayState.migrationsPerEpoch).toBe(1);
        expect(game.qDayState.maxEpochs).toBe(6);
    });
});
