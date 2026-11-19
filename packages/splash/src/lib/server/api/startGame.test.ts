import { describe, it, expect, vi } from 'vitest';
import { buildPlayersForStart, startGame } from './startGame';
import type { GameRecord } from '#lib/server/storage/types.js';

function pendingRecord(): GameRecord {
    return {
        gameId: 'sp-start',
        status: 'PENDING',
        createdAt: 1,
        lastUpdateAt: 1,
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
                { slotIndex: 1, type: 'AI', difficulty: 'hard' },
                { slotIndex: 2, type: 'Open' }
            ],
            settings: { matchMinutes: 2 }
        }
    };
}

describe('buildPlayersForStart', () => {
    it('fills AI slots with configured difficulty and Open slots as medium AI', () => {
        const players = buildPlayersForStart(pendingRecord());
        expect(players.map(p => ({ slot: p.slotIndex, isAI: p.isAI, difficulty: p.difficulty }))).toEqual([
            { slot: 0, isAI: false, difficulty: undefined },
            { slot: 1, isAI: true, difficulty: 'hard' },
            { slot: 2, isAI: true, difficulty: 'medium' }
        ]);
    });
});

describe('startGame', () => {
    it('returns success:false when game is not pending', async () => {
        const storage = {
            loadPendingGame: vi.fn(async () => null),
            saveGame: vi.fn()
        };
        const result = await startGame('missing', storage as never);
        expect(result).toEqual({ success: false });
        expect(storage.saveGame).not.toHaveBeenCalled();
    });

    it('rethrows unexpected save errors', async () => {
        const storage = {
            loadPendingGame: vi.fn(async () => pendingRecord()),
            saveGame: vi.fn(async () => {
                throw new Error('kv down');
            })
        };
        await expect(startGame('sp-start', storage as never)).rejects.toThrow('kv down');
    });

    it('sets playMode from resolvePlayMode on success', async () => {
        const storage = {
            loadPendingGame: vi.fn(async () => pendingRecord()),
            saveGame: vi.fn(async () => {})
        };
        const result = await startGame('sp-start', storage as never);
        expect(result.success).toBe(true);
        // 1 human + 2 AI → local
        expect(result.game?.playMode).toBe('local');
        expect(result.gameState?.gameId).toBe('sp-start');
    });
});
