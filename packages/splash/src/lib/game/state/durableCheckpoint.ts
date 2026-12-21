import type { SplashState } from '#lib/game/entities/gameTypes.js';

/** Cheap stable fingerprint so occupancy (dam) edits advance the durable key. */
function occupancyFingerprint(occupancyB64: string): number {
    let hash = 0;
    for (let i = 0; i < occupancyB64.length; i++) {
        hash = (Math.imul(31, hash) + occupancyB64.charCodeAt(i)) | 0;
    }
    return hash;
}

/**
 * Irreversible match progress: steal/own scores only increase, dams change via paint,
 * and phase advances. The room persists to DO storage whenever this changes, so a DO
 * restart cannot roll scores or dams back (#524).
 *
 * Steal/own are floored so fractional per-tick drain does not thrash DO puts.
 */
export function splashDurableCheckpointKey(state: SplashState): string {
    let steal = 0;
    let own = 0;
    for (const player of state.players) {
        steal += player.stealVolume;
        own += player.ownDrained;
    }
    const occHash = occupancyFingerprint(state.fluid.occupancyB64 ?? '');
    return `${Math.floor(steal)}:${Math.floor(own)}:${occHash}:${state.phase}`;
}
