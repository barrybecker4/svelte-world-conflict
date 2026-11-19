import { describe, it, expect, vi } from 'vitest';
import {
    validateJoinSlot,
    applyPlayerJoin,
    applyPlayerLeave,
    addPlayerToGame,
    removePlayerFromGame,
    canGameStart
} from './GameRecordOperations';
import type { GameRecord } from './types';
import type { Player } from '#lib/game/entities/gameTypes.js';

function pendingGame(overrides: Partial<GameRecord> = {}): GameRecord {
    return {
        gameId: 'sp-1',
        status: 'PENDING',
        createdAt: 1,
        lastUpdateAt: 10,
        gameType: 'MULTIPLAYER',
        players: [
            {
                slotIndex: 0,
                name: 'Host',
                color: '#51B8FF',
                isAI: false,
                stealVolume: 0,
                ownDrained: 0
            }
        ],
        pendingConfiguration: {
            playerSlots: [
                { slotIndex: 0, type: 'Set', name: 'Host' },
                { slotIndex: 1, type: 'Open' }
            ],
            settings: {}
        },
        ...overrides
    };
}

const joiner: Player = {
    slotIndex: 1,
    name: 'Guest',
    color: '#FF6B6B',
    isAI: false,
    stealVolume: 0,
    ownDrained: 0
};

describe('validateJoinSlot', () => {
    it('rejects non-pending games', () => {
        expect(validateJoinSlot(pendingGame({ status: 'ACTIVE' }), 1)).toEqual({
            ok: false,
            error: 'Game is not accepting new players'
        });
    });

    it('rejects non-Open slots', () => {
        expect(validateJoinSlot(pendingGame(), 0)).toEqual({
            ok: false,
            error: 'Slot is not open for joining'
        });
    });

    it('accepts a valid Open slot', () => {
        expect(validateJoinSlot(pendingGame(), 1)).toEqual({ ok: true });
    });
});

describe('applyPlayerJoin / applyPlayerLeave', () => {
    it('marks slot Set and adds player', () => {
        const game = pendingGame();
        applyPlayerJoin(game, joiner, 1);
        expect(game.players).toHaveLength(2);
        expect(game.pendingConfiguration?.playerSlots[1]).toMatchObject({ type: 'Set', name: 'Guest' });
    });

    it('reopens Set slot and removes player', () => {
        const game = pendingGame();
        applyPlayerJoin(game, joiner, 1);
        expect(applyPlayerLeave(game, 1)).toBe(true);
        expect(game.players).toHaveLength(1);
        expect(game.pendingConfiguration?.playerSlots[1]!.type).toBe('Open');
    });
});

describe('addPlayerToGame / removePlayerFromGame', () => {
    it('passes expected version on add and remove', async () => {
        const game = pendingGame();
        const save = vi.fn(async () => {});
        await addPlayerToGame(game, joiner, 1, save);
        expect(save).toHaveBeenCalledWith(game, 10);

        save.mockClear();
        game.lastUpdateAt = 20;
        await removePlayerFromGame(game, 1, save);
        expect(save).toHaveBeenCalledWith(game, 20);
    });
});

describe('canGameStart', () => {
    it('is false while Open slots remain', () => {
        expect(canGameStart(pendingGame())).toBe(false);
    });

    it('is true when all slots are filled', () => {
        const game = pendingGame();
        applyPlayerJoin(game, joiner, 1);
        expect(canGameStart(game)).toBe(true);
    });
});
