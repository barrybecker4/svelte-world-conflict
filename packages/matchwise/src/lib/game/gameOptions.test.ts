import { describe, expect, it } from 'vitest';
import { DEFAULT_MAX_PLAYERS, DEFAULT_SHOW_TRIADS, MAX_PLAYERS, MIN_PLAYERS } from './constants';
import { clampMaxPlayers, resolveCreateGameOptions } from './gameOptions';

describe('clampMaxPlayers', () => {
    it('clamps into the allowed range', () => {
        expect(clampMaxPlayers(0)).toBe(MIN_PLAYERS);
        expect(clampMaxPlayers(100)).toBe(MAX_PLAYERS);
        expect(clampMaxPlayers(4)).toBe(4);
    });

    it('falls back for non-finite input', () => {
        expect(clampMaxPlayers('nope')).toBe(MIN_PLAYERS);
        expect(clampMaxPlayers(NaN)).toBe(MIN_PLAYERS);
    });
});

describe('resolveCreateGameOptions', () => {
    it('uses defaults when options are omitted', () => {
        expect(resolveCreateGameOptions({})).toEqual({
            maxPlayers: DEFAULT_MAX_PLAYERS,
            settings: { showTriads: DEFAULT_SHOW_TRIADS }
        });
    });

    it('resolves provided options', () => {
        expect(resolveCreateGameOptions({ maxPlayers: 6, showTriads: true })).toEqual({
            maxPlayers: 6,
            settings: { showTriads: true }
        });
    });
});
