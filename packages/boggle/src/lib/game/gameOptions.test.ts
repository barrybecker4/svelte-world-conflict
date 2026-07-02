import { describe, it, expect } from 'vitest';
import {
    clampMaxPlayers,
    clampRoundDurationMinutes,
    resolveCreateGameOptions,
    resolveRoundDurationMs
} from './gameOptions';
import { MAX_PLAYERS, PLAYER_COLORS } from './constants';

describe('gameOptions', () => {
    it('clamps max players to seat and color limits', () => {
        expect(clampMaxPlayers(0)).toBe(1);
        expect(clampMaxPlayers(99)).toBe(Math.min(MAX_PLAYERS, PLAYER_COLORS.length));
        expect(clampMaxPlayers(2.9)).toBe(2);
    });

    it('clamps round duration minutes', () => {
        expect(clampRoundDurationMinutes(0)).toBe(1);
        expect(clampRoundDurationMinutes(99)).toBe(10);
    });

    it('resolves create-game options from partial body', () => {
        const opts = resolveCreateGameOptions({ maxPlayers: 3, roundDurationMinutes: 5, boardSize: 5 });
        expect(opts.maxPlayers).toBe(3);
        expect(opts.roundDurationMinutes).toBe(5);
        expect(opts.roundDurationMs).toBe(resolveRoundDurationMs(5));
        expect(opts.boardSize).toBe(5);
    });

    it('uses defaults for missing body fields', () => {
        const opts = resolveCreateGameOptions({});
        expect(opts.maxPlayers).toBe(2);
        expect(opts.roundDurationMinutes).toBe(2);
        expect(opts.boardSize).toBe(4);
    });
});
