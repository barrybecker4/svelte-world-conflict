import { WEB_HOCKEY_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { GamePhase } from '$lib/game/constants/gameConstants';
import type { WebHockeyState, MalletState, SfxEvent } from '$lib/game/entities/gameTypes';

export function isPlayerSpectating(localSlotIndex: number | null, mallets: Record<number, MalletState>): boolean {
    if (localSlotIndex === null) return false;
    const m = mallets[localSlotIndex];
    return m !== undefined && !m.active;
}

export function formatCountdownText(
    phase: GamePhase,
    countdownTicksRemaining: number,
    faceoffTicksRemaining: number
): string {
    if (phase === 'countdown') {
        if (countdownTicksRemaining <= 0) return 'GO!';
        return String(Math.ceil(countdownTicksRemaining / WEB_HOCKEY_CONSTANTS.TICK_RATE_HZ));
    }
    if (phase === 'faceoff' && faceoffTicksRemaining > 0) {
        return 'Face-off';
    }
    return '';
}

export function didPhaseJustFinish(prevPhase: GamePhase, newPhase: GamePhase): boolean {
    return newPhase === 'finished' && prevPhase !== 'finished';
}

export function isStaleStateUpdate(latestTick: number, newTick: number): boolean {
    return newTick < latestTick;
}

export interface StateUpdateEffects {
    justFinished: boolean;
    sfxEvents: SfxEvent[];
}

export function computeStateUpdateEffects(
    prevState: WebHockeyState,
    newState: WebHockeyState
): StateUpdateEffects {
    return {
        justFinished: didPhaseJustFinish(prevState.phase, newState.phase),
        sfxEvents: newState.sfxEvents?.length ? [...newState.sfxEvents] : []
    };
}
