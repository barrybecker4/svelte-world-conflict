import { isFermiCountdownArmed } from '#lib/game/phases.js';
import type { GameRecord } from '#lib/game/types.js';
import type { FermiUiPhase } from './fermiPhaseUi';

const AFTER_DEADLINE_MS = 250;
const STILL_EXPIRED_MS = 2000;
const FIRST_RETRY_MS = 1000;
const MAX_RETRY_MS = 10_000;

/**
 * When the client should next ask the server for the game without waiting for a push, or null if it need not.
 * Phases only advance when the server is read, and a failed load leaves the screen stale.
 */
export function fermiResyncDelayMs(input: {
    game: GameRecord | null;
    uiPhase: FermiUiPhase;
    failedLoads: number;
    now: number;
}): number | null {
    const { game, uiPhase, failedLoads, now } = input;
    if (uiPhase !== 'playing' && uiPhase !== 'completed') return null;
    if (failedLoads > 0) return Math.min(FIRST_RETRY_MS * 2 ** (failedLoads - 1), MAX_RETRY_MS);
    if (!game || game.status !== 'ACTIVE' || !isFermiCountdownArmed(game)) return null;

    const remaining = game.fermi.phaseEndsAt - now;
    return remaining > 0 ? remaining + AFTER_DEADLINE_MS : STILL_EXPIRED_MS;
}
