import { describe, it, expect, vi } from 'vitest';
import type { GameRecord } from './GameStorage';
import { addPlayerToGame } from './GameRecordOperations';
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
});
