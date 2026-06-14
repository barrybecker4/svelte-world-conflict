import { describe, it, expect, vi } from 'vitest';
import type { GameRecord } from './GameStorage';
import { addPlayerToGame, removePlayerFromGame, canGameStart } from './GameRecordOperations';
import { createPlayer } from '$lib/server/api-utils';

function makePendingGame(): GameRecord {
    return {
        gameId: 'tb-test',
        status: 'PENDING',
        players: [createPlayer('Host', 0, false)],
        createdAt: Date.now(),
        lastUpdateAt: Date.now(),
        gameType: 'MULTIPLAYER',
        pendingConfiguration: {
            playerSlots: [
                { slotIndex: 0, type: 'Set', name: 'Host' },
                { slotIndex: 1, type: 'Open' }
            ],
            settings: { mapId: 'arena-classic' }
        }
    };
}

describe('addPlayerToGame', () => {
    it('joins an open slot in a two-player pending game', async () => {
        const game = makePendingGame();
        const saveGame = vi.fn(async () => {});

        const result = await addPlayerToGame(
            game,
            createPlayer('Guest', 1, false),
            1,
            saveGame
        );

        expect(result).toEqual({ ok: true });
        expect(game.players).toHaveLength(2);
        expect(game.pendingConfiguration?.playerSlots[1]?.type).toBe('Set');
        expect(saveGame).toHaveBeenCalledOnce();
    });

    it('rejects joining an AI slot', async () => {
        const game = makePendingGame();
        game.pendingConfiguration!.playerSlots[1] = {
            slotIndex: 1,
            type: 'AI',
            name: 'Frost',
            difficulty: 'easy'
        };
        game.players.push(createPlayer('Frost', 1, true, 'easy'));

        const result = await addPlayerToGame(
            game,
            createPlayer('Guest', 1, false),
            1,
            vi.fn(async () => {})
        );

        expect(result).toEqual({ ok: false, error: 'Slot is not open for joining' });
    });

    it('rejects when game is not PENDING', async () => {
        const game = makePendingGame();
        game.status = 'ACTIVE';

        const result = await addPlayerToGame(game, createPlayer('Guest', 1, false), 1, vi.fn());

        expect(result).toEqual({ ok: false, error: 'Game is not accepting new players' });
    });

    it('rejects when slot is already occupied', async () => {
        const game = makePendingGame();
        game.players.push(createPlayer('Other', 1, false));
        game.pendingConfiguration!.playerSlots[1] = { slotIndex: 1, type: 'Set', name: 'Other' };

        const result = await addPlayerToGame(game, createPlayer('Guest', 1, false), 1, vi.fn());

        expect(result).toEqual({ ok: false, error: 'Slot is not open for joining' });
    });
});

describe('removePlayerFromGame', () => {
    it('removes a human player and reopens the slot', async () => {
        const game = makePendingGame();
        game.players.push(createPlayer('Guest', 1, false));
        game.pendingConfiguration!.playerSlots[1] = { slotIndex: 1, type: 'Set', name: 'Guest' };

        const saveGame = vi.fn(async () => {});
        const removed = await removePlayerFromGame(game, 1, saveGame);

        expect(removed).toBe(true);
        expect(game.players).toHaveLength(1);
        expect(game.pendingConfiguration?.playerSlots[1]?.type).toBe('Open');
        expect(saveGame).toHaveBeenCalledOnce();
    });

    it('returns false when game is not PENDING', async () => {
        const game = makePendingGame();
        game.status = 'ACTIVE';

        const removed = await removePlayerFromGame(game, 0, vi.fn());

        expect(removed).toBe(false);
    });

    it('returns false when slot is not Set', async () => {
        const game = makePendingGame();

        const removed = await removePlayerFromGame(game, 1, vi.fn());

        expect(removed).toBe(false);
    });
});

describe('canGameStart', () => {
    it('returns true when all slots are Set or AI', () => {
        const game = makePendingGame();
        game.pendingConfiguration!.playerSlots[1] = { slotIndex: 1, type: 'Set', name: 'Guest' };

        expect(canGameStart(game)).toBe(true);
    });

    it('returns false when an Open slot remains', () => {
        const game = makePendingGame();

        expect(canGameStart(game)).toBe(false);
    });

    it('returns false when game is not PENDING', () => {
        const game = makePendingGame();
        game.pendingConfiguration!.playerSlots[1] = { slotIndex: 1, type: 'Set', name: 'Guest' };
        game.status = 'ACTIVE';

        expect(canGameStart(game)).toBe(false);
    });

    it('returns true when remaining slots are AI (no Open slots)', () => {
        const game = makePendingGame();
        game.pendingConfiguration!.playerSlots[1] = { slotIndex: 1, type: 'AI', difficulty: 'easy' };

        expect(canGameStart(game)).toBe(true);
    });
});
