import { describe, expect, it } from 'vitest';
import { applyIncomingGameState } from './applyIncomingGameState';
import type { GameRecord } from '$lib/game/types';

function game(lastUpdateAt: number): GameRecord {
    return {
        gameId: 'dnd-test',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 1,
        players: [{ slotIndex: 0, name: 'Alice', color: '#f00' }],
        lastUpdateAt,
        dnd: {
            scenarioId: 'test',
            sheets: {},
            log: { compressedSummary: '', recentEvents: [] },
            chatTail: []
        },
        createdAt: Date.now()
    };
}

describe('applyIncomingGameState', () => {
    it('ignores stale updates', () => {
        const prev = game(2000);
        const incoming = game(1000);
        const result = applyIncomingGameState({
            prev,
            incoming,
            dmPhase: 'idle',
            playerSlot: 0
        });
        expect(result.game).toBe(prev);
        expect(result.resetDm).toBe(false);
    });

    it('applies newer updates and resets DM UI', () => {
        const prev = game(1000);
        const incoming = game(2000);
        const result = applyIncomingGameState({
            prev,
            incoming,
            dmPhase: 'idle',
            playerSlot: 0
        });
        expect(result.game.lastUpdateAt).toBe(2000);
        expect(result.resetDm).toBe(true);
    });
});
