import { describe, expect, it } from 'vitest';
import {
    INITIAL_COUNTDOWN_SOUND_STATE,
    stepTimedCountdownSound
} from './countdownSound';

describe('stepTimedCountdownSound', () => {
    const endsAt = 10_000;

    it('ticks once per second in the warning window', () => {
        let state = INITIAL_COUNTDOWN_SOUND_STATE;
        const first = stepTimedCountdownSound(state, {
            endsAt,
            uiPhase: 'playing',
            gameStatus: 'ACTIVE',
            now: endsAt - 9500
        });
        expect(first.action).toBe('tick');
        state = first.state;

        const sameSecond = stepTimedCountdownSound(state, {
            endsAt,
            uiPhase: 'playing',
            gameStatus: 'ACTIVE',
            now: endsAt - 9200
        });
        expect(sameSecond.action).toBeNull();

        const nextSecond = stepTimedCountdownSound(sameSecond.state, {
            endsAt,
            uiPhase: 'playing',
            gameStatus: 'ACTIVE',
            now: endsAt - 8500
        });
        expect(nextSecond.action).toBe('tick');
    });

    it('does not tick above the warning window', () => {
        const result = stepTimedCountdownSound(INITIAL_COUNTDOWN_SOUND_STATE, {
            endsAt,
            uiPhase: 'playing',
            gameStatus: 'ACTIVE',
            now: endsAt - 15_000
        });
        expect(result.action).toBeNull();
    });

    it('emits timeUp once when crossing zero', () => {
        let state = stepTimedCountdownSound(INITIAL_COUNTDOWN_SOUND_STATE, {
            endsAt,
            uiPhase: 'playing',
            gameStatus: 'ACTIVE',
            now: endsAt - 500
        }).state;
        expect(state.lastHeardSecs).toBe(1);

        const up = stepTimedCountdownSound(state, {
            endsAt,
            uiPhase: 'playing',
            gameStatus: 'ACTIVE',
            now: endsAt
        });
        expect(up.action).toBe('timeUp');

        const again = stepTimedCountdownSound(up.state, {
            endsAt,
            uiPhase: 'playing',
            gameStatus: 'ACTIVE',
            now: endsAt + 200
        });
        expect(again.action).toBeNull();
    });

    it('resets outside playing timed games', () => {
        const result = stepTimedCountdownSound(
            { sessionKey: 'x', lastHeardSecs: 3 },
            {
                endsAt: null,
                uiPhase: 'playing',
                gameStatus: 'ACTIVE'
            }
        );
        expect(result.state).toEqual(INITIAL_COUNTDOWN_SOUND_STATE);
        expect(result.action).toBeNull();
    });
});
