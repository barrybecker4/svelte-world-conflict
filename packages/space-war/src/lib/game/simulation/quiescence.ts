import type { SpaceWarState } from '$lib/game/entities/gameTypes';

/**
 * True when the room can skip simulation ticks to save DO CPU.
 * Must stay false during countdown (timer must advance) and during playing
 * (match clock, energy recharge, respawn timers, and gravity all need ticks).
 */
export function isSpaceWarQuiescent(state: SpaceWarState): boolean {
    if (state.phase === 'finished') return true;

    if (state.phase === 'countdown') return false;

    if (state.phase !== 'playing') return false;

    const anyRespawning = Object.values(state.ships).some(
        s => !s.alive && s.respawnTicksRemaining > 0
    );
    if (anyRespawning) return false;

    if (state.matchTicksRemaining > 0) return false;

    const anyMoving = Object.values(state.ships).some(
        s => s.alive && (Math.abs(s.vx) > 0.01 || Math.abs(s.vy) > 0.01)
    );
    if (anyMoving) return false;
    if (state.photons.length > 0) return false;
    if (state.explosions.length > 0) return false;

    const anyActiveInput = Object.values(state.ships).some(s => {
        if (!s.alive) return false;
        const c = s.control;
        return c.thrust || c.cloak || c.rotate !== 'straight' || c.shiftEnergy !== 'none';
    });
    if (anyActiveInput) return false;

    const anyHyperspace = Object.values(state.ships).some(s => s.hyperspacePhase !== null);
    if (anyHyperspace) return false;

    return true;
}
