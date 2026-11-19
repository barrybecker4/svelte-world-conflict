import { COUNTDOWN_WARNING_SECONDS } from '#lib/game/constants.js';
import { secsUntilEndsAt } from '#lib/game/timer.js';

export type CountdownSoundAction = 'tick' | 'timeUp' | null;

export type CountdownSoundState = {
    sessionKey: string;
    lastHeardSecs: number | null;
};

export const INITIAL_COUNTDOWN_SOUND_STATE: CountdownSoundState = {
    sessionKey: '',
    lastHeardSecs: null
};

export function stepTimedCountdownSound(
    state: CountdownSoundState,
    input: {
        endsAt: number | null | undefined;
        uiPhase: string;
        gameStatus: string;
        warningSeconds?: number;
        now?: number;
    }
): { state: CountdownSoundState; action: CountdownSoundAction } {
    const {
        endsAt,
        uiPhase,
        gameStatus,
        warningSeconds = COUNTDOWN_WARNING_SECONDS,
        now = Date.now()
    } = input;

    if (uiPhase !== 'playing' || gameStatus !== 'ACTIVE' || endsAt == null) {
        return { state: INITIAL_COUNTDOWN_SOUND_STATE, action: null };
    }

    const sessionKey = String(endsAt);
    let nextState =
        sessionKey === state.sessionKey ? state : { sessionKey, lastHeardSecs: null as number | null };

    const secs = secsUntilEndsAt(endsAt, now);

    if (secs > 0) {
        if (secs > warningSeconds) {
            return { state: { ...nextState, lastHeardSecs: null }, action: null };
        }
        if (nextState.lastHeardSecs === secs) {
            return { state: nextState, action: null };
        }
        return { state: { ...nextState, lastHeardSecs: secs }, action: 'tick' };
    }

    const action = nextState.lastHeardSecs !== null && nextState.lastHeardSecs > 0 ? 'timeUp' : null;
    return { state: { ...nextState, lastHeardSecs: 0 }, action };
}
