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
import type { GameSettings, Player } from '#lib/game/entities/gameTypes.js';

const settings = { boardPreset: 'medium', speed: 1 } as GameSettings;

function pendingGame(overrides: Partial<GameRecord> = {}): GameRecord {
    return {
        gameId: 'sn-1',
        status: 'PENDING',
        createdAt: 1,
        lastUpdateAt: 10,
        gameType: 'MULTIPLAYER',
        players: [{ slotIndex: 0, name: 'Host', color: '#fff', isAI: false }],
        pendingConfiguration: {
            playerSlots: [
                { slotIndex: 0, type: 'Set', name: 'Host' },
                { slotIndex: 1, type: 'Open' }
            ],
            settings
        },
        ...overrides
    };
}

const joiner: Player = { slotIndex: 1, name: 'Guest', color: '#000', isAI: false };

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

    it('rejects occupied Open slots', () => {
        const game = pendingGame({
            players: [
                { slotIndex: 0, name: 'Host', color: '#fff', isAI: false },
                { slotIndex: 1, name: 'Taken', color: '#000', isAI: false }
            ]
        });
        expect(validateJoinSlot(game, 1)).toEqual({ ok: false, error: 'Slot is already taken' });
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
        expect(game.pendingConfiguration?.playerSlots[1].type).toBe('Open');
    });
});

describe('addPlayerToGame / removePlayerFromGame', () => {
    it('saves with expected version on join', async () => {
        const game = pendingGame();
        const saveGame = vi.fn(async () => {});
        const result = await addPlayerToGame(game, joiner, 1, saveGame);
        expect(result).toEqual({ ok: true });
        expect(saveGame).toHaveBeenCalledWith(game, 10);
    });

    it('saves on successful leave', async () => {
        const game = pendingGame();
        applyPlayerJoin(game, joiner, 1);
        const saveGame = vi.fn(async () => {});
        expect(await removePlayerFromGame(game, 1, saveGame)).toBe(true);
        expect(saveGame).toHaveBeenCalledOnce();
    });
});

describe('canGameStart', () => {
    it('is false while Open slots remain', () => {
        expect(canGameStart(pendingGame())).toBe(false);
    });

    it('is true when no Open slots remain', () => {
        const game = pendingGame();
        applyPlayerJoin(game, joiner, 1);
        expect(canGameStart(game)).toBe(true);
    });
});
