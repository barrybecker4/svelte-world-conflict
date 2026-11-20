import { TANK_BATTLE_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { GamePhase } from '#lib/game/constants/gameConstants.js';
import type { TankBattleState, TankState } from '#lib/game/entities/gameTypes.js';
import type { ExplosionSpawn } from '#lib/game/rendering/drawExplosion.js';
import type { ImpactSpawn } from '#lib/game/rendering/drawImpact.js';
import { collectNewEliminationExplosions } from '#lib/game/rendering/explosionSpawns.js';

export function isPlayerSpectating(localSlotIndex: number | null, tanks: Record<number, TankState>): boolean {
    if (localSlotIndex === null) return false;
    const tank = tanks[localSlotIndex];
    return tank !== undefined && !tank.alive;
}

export function formatCountdownText(phase: GamePhase, countdownTicksRemaining: number): string {
    if (phase !== 'countdown') return '';
    if (countdownTicksRemaining <= 0) return 'GO!';
    const seconds = Math.ceil(countdownTicksRemaining / TANK_BATTLE_CONSTANTS.TICK_RATE_HZ);
    return String(seconds);
}

export const GO_BANNER_MS = 1500;
/** A client whose first view is this far into play still gets a "GO!" so the start is not silent. */
const LATE_START_GRACE_TICKS = 3 * TANK_BATTLE_CONSTANTS.TICK_RATE_HZ;
const COUNTDOWN_TICKS = TANK_BATTLE_CONSTANTS.COUNTDOWN_SECONDS * TANK_BATTLE_CONSTANTS.TICK_RATE_HZ;

type StartView = { phase: GamePhase; tick: number };

/**
 * When this client should hide the "GO!" banner, or null if no banner is due. Shown when the
 * countdown ends on screen, or when the client first arrives just after the match started.
 */
export function goBannerUntil(prev: StartView | null, next: StartView, nowMs: number): number | null {
    if (next.phase !== 'playing') return null;
    if (prev?.phase === 'countdown') return nowMs + GO_BANNER_MS;
    if (!prev && next.tick - COUNTDOWN_TICKS <= LATE_START_GRACE_TICKS) return nowMs + GO_BANNER_MS;
    return null;
}

export function didPhaseJustFinish(prevPhase: GamePhase, newPhase: GamePhase): boolean {
    return newPhase === 'finished' && prevPhase !== 'finished';
}

/**
 * gameUpdate carries the server tick as a sequence number. A stale update (lower tick
 * than what's already applied) should be dropped rather than rewinding rendering.
 * Resign-triggered finishes reuse the current tick (no new simulation step), so equal
 * ticks must still pass through.
 */
export function isStaleStateUpdate(latestTick: number, newTick: number): boolean {
    return newTick < latestTick;
}

export interface StateUpdateEffects {
    playFireSound: boolean;
    newExplosions: ExplosionSpawn[];
    newImpacts: ImpactSpawn[];
    justFinished: boolean;
}

function collectHitImpacts(prevState: TankBattleState, newState: TankBattleState): ImpactSpawn[] {
    const impacts: ImpactSpawn[] = [];

    for (const player of newState.players) {
        const slot = player.slotIndex;
        const prevTank = prevState.tanks[slot];
        const newTank = newState.tanks[slot];
        if (prevTank && newTank && newTank.alive && newTank.health < prevTank.health) {
            impacts.push({ x: newTank.x, y: newTank.y, kind: 'tank', color: player.color });
        }
    }

    const prevWallMap = new Map(prevState.walls.map(w => [w.id, w]));
    for (const wall of newState.walls) {
        const prev = prevWallMap.get(wall.id);
        if (prev && (wall.health < prev.health || (!prev.destroyed && wall.destroyed))) {
            impacts.push({
                x: wall.x + wall.width / 2,
                y: wall.y + wall.height / 2,
                kind: 'block',
                color: '#8b7355'
            });
        }
    }

    return impacts;
}

export function computeStateUpdateEffects(
    prevState: TankBattleState,
    newState: TankBattleState,
    seenEliminated: Set<number>
): StateUpdateEffects {
    return {
        playFireSound: newState.bullets.length > prevState.bullets.length,
        newExplosions: collectNewEliminationExplosions(newState, seenEliminated),
        newImpacts: collectHitImpacts(prevState, newState),
        justFinished: didPhaseJustFinish(prevState.phase, newState.phase)
    };
}
