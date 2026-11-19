import { WEB_HOCKEY_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { GamePhase } from '#lib/game/constants/gameConstants.js';
import type { WebHockeyState, MalletState, SfxEvent } from '#lib/game/entities/gameTypes.js';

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

/** Client-only hit feedback: drawn until auth catches up, diverges, or TTL expires. */
export const SPECULATIVE_PUCK = {
    DIVERGE_DIST: 40,
    DIVERGE_VEL: 200,
    CONVERGE_DIST: 12,
    CONVERGE_VEL: 80,
    /** Hide latency for a few ticks; never pin the drawn puck forever. */
    TTL_MS: 150
} as const;

export type SpeculativePuckPose = { x: number; y: number; vx: number; vy: number };

/**
 * Decide whether to keep drawing a speculative puck overlay.
 * Previous logic only cleared on divergence, so a soft trap near the predicted
 * pose left one client with a frozen puck while auth (and AI) kept updating.
 */
export function reconcileSpeculativePuck(
    speculative: SpeculativePuckPose | null,
    auth: SpeculativePuckPose,
    phase: GamePhase,
    setAtMs: number,
    nowMs: number
): SpeculativePuckPose | null {
    if (!speculative) return null;
    if (phase !== 'playing') return null;
    if (nowMs - setAtMs >= SPECULATIVE_PUCK.TTL_MS) return null;

    const dist = Math.hypot(speculative.x - auth.x, speculative.y - auth.y);
    const velDelta = Math.hypot(speculative.vx - auth.vx, speculative.vy - auth.vy);

    if (dist <= SPECULATIVE_PUCK.CONVERGE_DIST && velDelta <= SPECULATIVE_PUCK.CONVERGE_VEL) {
        return null;
    }
    if (dist > SPECULATIVE_PUCK.DIVERGE_DIST || velDelta > SPECULATIVE_PUCK.DIVERGE_VEL) {
        return null;
    }
    return speculative;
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
