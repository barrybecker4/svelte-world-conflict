import { describe, expect, it } from 'vitest';
import {
    DEFAULT_END_CONDITION,
    DEFAULT_FIRST_TO_N,
    DEFAULT_HINT_LEVEL,
    DEFAULT_MAX_PLAYERS,
    DEFAULT_TIMED_SECONDS,
    MAX_PLAYERS,
    MIN_PLAYERS
} from './constants';
import { clampMaxPlayers, normalizeSettings, resolveCreateGameOptions } from './gameOptions';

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
            settings: {
                endCondition: DEFAULT_END_CONDITION,
                hintLevel: DEFAULT_HINT_LEVEL
            }
        });
    });

    it('resolves timed mode with presets', () => {
        expect(resolveCreateGameOptions({ maxPlayers: 6, endCondition: 'timed', timedSeconds: 180 })).toEqual({
            maxPlayers: 6,
            settings: {
                endCondition: 'timed',
                timedSeconds: 180,
                hintLevel: DEFAULT_HINT_LEVEL
            }
        });
    });

    it('defaults timed seconds when timed mode omits them', () => {
        expect(resolveCreateGameOptions({ endCondition: 'timed' }).settings.timedSeconds).toBe(
            DEFAULT_TIMED_SECONDS
        );
    });

    it('resolves first-to-N presets', () => {
        expect(resolveCreateGameOptions({ endCondition: 'firstToN', firstToN: 3 }).settings).toEqual({
            endCondition: 'firstToN',
            firstToN: 3,
            hintLevel: DEFAULT_HINT_LEVEL
        });
    });

    it('defaults firstToN when omitted', () => {
        expect(resolveCreateGameOptions({ endCondition: 'firstToN' }).settings.firstToN).toBe(DEFAULT_FIRST_TO_N);
    });

    it('migrates legacy showTriads true to reveal', () => {
        expect(resolveCreateGameOptions({ showTriads: true }).settings.hintLevel).toBe('reveal');
    });

    it('migrates legacy showTriads false to off', () => {
        expect(resolveCreateGameOptions({ showTriads: false }).settings.hintLevel).toBe('off');
    });

    it('prefers explicit hintLevel over showTriads', () => {
        expect(resolveCreateGameOptions({ hintLevel: 'partial', showTriads: true }).settings.hintLevel).toBe(
            'partial'
        );
    });

    it('accepts numeric strings from form selects', () => {
        expect(
            resolveCreateGameOptions({
                endCondition: 'timed',
                timedSeconds: '600' as unknown as 600
            }).settings.timedSeconds
        ).toBe(600);
    });
});

describe('normalizeSettings', () => {
    it('fills defaults for empty input', () => {
        expect(normalizeSettings(null)).toEqual({
            endCondition: DEFAULT_END_CONDITION,
            hintLevel: DEFAULT_HINT_LEVEL
        });
    });

    it('migrates legacy showTriads on persisted settings', () => {
        expect(normalizeSettings({ showTriads: true } as never).hintLevel).toBe('reveal');
    });
});
