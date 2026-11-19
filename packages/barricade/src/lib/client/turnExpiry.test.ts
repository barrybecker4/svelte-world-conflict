import { describe, expect, it } from 'vitest';
import { createInitialState } from '#lib/game/state.js';
import { PLAYER_COLORS } from '#lib/game/constants.js';
import type { GameRecord, Player } from '#lib/game/types.js';
import { stepTurnExpiry, turnExpirySessionKey } from './turnExpiry';

function makeGame(overrides: Partial<GameRecord> = {}): GameRecord {
    const now = 1_000_000;
    const players: Player[] = [
        { slotIndex: 0, name: 'Host', color: PLAYER_COLORS[0], isAI: false },
        { slotIndex: 1, name: 'Guest', color: PLAYER_COLORS[1], isAI: false }
    ];
    return {
        gameId: 'g1',
        status: 'ACTIVE',
        players,
        barricade: createInitialState(),
        createdAt: now,
        lastMoveAt: now,
        lastUpdateAt: now,
        currentPlayerSlot: 0,
        turnSeconds: 60,
        turnEndsAt: now + 60_000,
        ...overrides
    };
}

describe('turnExpiry', () => {
    it('builds session key from seat and deadline', () => {
        const game = makeGame();
        expect(turnExpirySessionKey(game)).toBe(
            `${game.barricade.currentPlayer}:${game.turnEndsAt}`
        );
    });

    it('schedules reload once when timer hits zero', () => {
        const game = makeGame({ turnEndsAt: 1_000_000 });
        const key = turnExpirySessionKey(game)!;
        const first = stepTurnExpiry(game, { expiredSessionKey: null }, game.turnEndsAt!);
        expect(first).toEqual({ expiredSessionKey: key, shouldReload: true });
        const second = stepTurnExpiry(game, first, game.turnEndsAt!);
        expect(second).toEqual({ expiredSessionKey: key, shouldReload: false });
    });

    it('does not reload while time remains', () => {
        const game = makeGame({ turnEndsAt: 1_000_005 });
        const result = stepTurnExpiry(game, { expiredSessionKey: null }, 1_000_000);
        expect(result).toEqual({ expiredSessionKey: null, shouldReload: false });
    });
});
