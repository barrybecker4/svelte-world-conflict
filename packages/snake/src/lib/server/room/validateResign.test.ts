import { describe, it, expect } from 'vitest';
import { validateResign } from './validateResign';
import type { GameRecord } from '#lib/server/storage/types.js';
import type { SnakeState } from '#lib/game/entities/gameTypes.js';

function record(phase: SnakeState['phase'], alive = true): GameRecord {
    return {
        gameId: 'sn-1',
        status: 'ACTIVE',
        createdAt: 1,
        lastUpdateAt: 1,
        gameType: 'MULTIPLAYER',
        players: [{ slotIndex: 0, name: 'Host', color: '#fff', isAI: false }],
        gameState: {
            phase,
            snakes: {
                0: { slotIndex: 0, alive, path: [], heading: 0, length: 1, fadeTicksRemaining: 0 }
            }
        } as unknown as SnakeState
    };
}

describe('validateResign', () => {
    it('allows resign during playing or countdown', () => {
        expect(validateResign(record('playing'), 0)).toEqual({
            ok: true,
            action: { type: 'resign', slotIndex: 0 }
        });
        expect(validateResign(record('countdown'), 0).ok).toBe(true);
    });

    it('rejects when game has no state', () => {
        const game = record('playing');
        delete game.gameState;
        expect(validateResign(game, 0)).toMatchObject({ ok: false, status: 400 });
    });

    it('rejects wrong phase, missing snake, or dead snake', () => {
        expect(validateResign(record('interstitial'), 0)).toMatchObject({
            ok: false,
            error: 'Game not active'
        });
        expect(validateResign(record('playing'), 1)).toMatchObject({
            ok: false,
            error: 'Player not found'
        });
        expect(validateResign(record('playing', false), 0)).toMatchObject({
            ok: false,
            error: 'Snake already dead'
        });
    });
});
