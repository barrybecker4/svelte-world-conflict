import type { GamePhase } from '#lib/game/constants/gameConstants.js';
import type { SfxEvent, SplashState } from '#lib/game/entities/gameTypes.js';

/** Splash has no respawn/spectate — humans always paint during play. */
export function isPlayerSpectating(_localSlotIndex: number | null, _phase?: GamePhase): boolean {
    return false;
}

export function formatCountdownText(
    phase: GamePhase,
    countdownEndsAt: number | null,
    now = Date.now()
): string {
    if (phase !== 'countdown' || countdownEndsAt == null) return '';
    const remainingMs = countdownEndsAt - now;
    if (remainingMs <= 0) return 'GO!';
    return String(Math.ceil(remainingMs / 1000));
}

export function formatMatchClock(matchEndsAt: number | null, now = Date.now()): string {
    if (matchEndsAt == null) return '—';
    const remainingMs = Math.max(0, matchEndsAt - now);
    const totalSec = Math.ceil(remainingMs / 1000);
    const min = Math.floor(totalSec / 60);
    const sec = totalSec % 60;
    return `${min}:${sec.toString().padStart(2, '0')}`;
}

export interface StateUpdateEffects {
    justFinished: boolean;
    sfxEvents: SfxEvent[];
}

export function computeStateUpdateEffects(
    prevState: SplashState,
    newState: SplashState
): StateUpdateEffects {
    return {
        justFinished: newState.phase === 'finished' && prevState.phase !== 'finished',
        sfxEvents: newState.sfxEvents?.length ? [...newState.sfxEvents] : []
    };
}
