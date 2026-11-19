import { COUNTDOWN_WARNING_SECONDS } from '#lib/game/constants.js';
import { secsUntilTurnEnd } from '#lib/game/timer.js';
import type { GameRecord } from '#lib/game/types.js';

export type CountdownSoundAction = 'tick' | 'timeUp' | null;

export type CountdownSoundState = {
    sessionKey: string;
    lastTick: number;
    prevSecs: number | null;
};

export const INITIAL_COUNTDOWN_SOUND_STATE: CountdownSoundState = {
    sessionKey: '',
    lastTick: -1,
    prevSecs: null
};

export function babbleCountdownSessionKey(game: GameRecord): string {
    return `${game.babble.currentPlayerSlot}:${game.babble.turnEndsAt}`;
}

export function stepBabbleCountdownSound(
    state: CountdownSoundState,
    input: {
        currentTick: number;
        game: GameRecord;
        uiPhase: string;
        mySlotIndex: number | null;
        warningSeconds?: number;
        now?: number;
    }
): { state: CountdownSoundState; action: CountdownSoundAction } {
    const {
        currentTick,
        game,
        uiPhase,
        mySlotIndex,
        warningSeconds = COUNTDOWN_WARNING_SECONDS,
        now = Date.now()
    } = input;

    if (uiPhase !== 'playing' || game.status !== 'ACTIVE') {
        return { state: INITIAL_COUNTDOWN_SOUND_STATE, action: null };
    }
    if (game.babble.playMode !== 'turn' || game.babble.turnEndsAt == null) {
        return { state: INITIAL_COUNTDOWN_SOUND_STATE, action: null };
    }
    if (mySlotIndex === null || mySlotIndex !== game.babble.currentPlayerSlot) {
        return { state: INITIAL_COUNTDOWN_SOUND_STATE, action: null };
    }

    const sessionKey = babbleCountdownSessionKey(game);
    const sessionChanged = sessionKey !== state.sessionKey;
    let nextState = state;

    if (sessionChanged) {
        nextState = { sessionKey, lastTick: -1, prevSecs: null };
    }
    if (!sessionChanged && currentTick === state.lastTick) {
        return { state: nextState, action: null };
    }

    nextState = { ...nextState, lastTick: currentTick };
    const secs = secsUntilTurnEnd(game.babble.turnEndsAt, now);

    if (secs > 0) {
        const action = secs <= warningSeconds ? 'tick' : null;
        return { state: { ...nextState, prevSecs: secs }, action };
    }

    const action = nextState.prevSecs !== null && nextState.prevSecs > 0 ? 'timeUp' : null;
    return { state: { ...nextState, prevSecs: 0 }, action };
}
