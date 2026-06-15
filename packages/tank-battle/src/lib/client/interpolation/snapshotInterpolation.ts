import type { BulletState, TankBattleState } from '$lib/game/entities/gameTypes';
import { TANK_BATTLE_CONSTANTS } from '$lib/game/constants/gameConstants';

function lerp(a: number, b: number, t: number): number {
    return a + (b - a) * t;
}

function lerpAngle(a: number, b: number, t: number): number {
    let diff = b - a;
    while (diff > Math.PI) diff -= 2 * Math.PI;
    while (diff < -Math.PI) diff += 2 * Math.PI;
    return a + diff * t;
}

function lerpBullets(
    bulletsA: BulletState[],
    bulletsB: BulletState[],
    t: number
): BulletState[] {
    const indexA = new Map<string, BulletState>();
    for (const b of bulletsA) indexA.set(b.id, b);

    return bulletsB.map(bB => {
        const bA = indexA.get(bB.id);
        if (!bA) return { ...bB };
        return {
            ...bB,
            x: lerp(bA.x, bB.x, t),
            y: lerp(bA.y, bB.y, t)
        };
    });
}

/** Lerp positions/angles between two snapshots. Non-positional fields come from b (latest). */
export function lerpTankBattleState(
    a: TankBattleState,
    b: TankBattleState,
    t: number
): TankBattleState {
    const tanks = { ...b.tanks };
    for (const [slotStr, tankB] of Object.entries(b.tanks)) {
        const slot = Number(slotStr);
        const tankA = a.tanks[slot];
        if (!tankA || !tankB.alive) {
            tanks[slot] = { ...tankB };
            continue;
        }
        tanks[slot] = {
            ...tankB,
            x: lerp(tankA.x, tankB.x, t),
            y: lerp(tankA.y, tankB.y, t),
            angle: lerpAngle(tankA.angle, tankB.angle, t),
            vx: lerp(tankA.vx, tankB.vx, t),
            vy: lerp(tankA.vy, tankB.vy, t)
        };
    }

    return {
        ...b,
        tanks,
        bullets: lerpBullets(a.bullets, b.bullets, t)
    };
}

/**
 * Extrapolates all living tanks forward using their last-known velocity.
 * Applied only after the normal lerp window ends (when the next server update is overdue)
 * so it doesn't double-count movement during interpolation. Capped at 3 ticks (150 ms)
 * to avoid large mispredictions on long outages.
 */
export function extrapolateByVelocity(state: TankBattleState, elapsedMs: number): TankBattleState {
    const ticks = Math.min(elapsedMs / TANK_BATTLE_CONSTANTS.TICK_MS, 3);
    if (ticks <= 0) return state;

    const tanks = { ...state.tanks };
    let changed = false;

    for (const [slotStr, tank] of Object.entries(state.tanks)) {
        if (!tank.alive || (tank.vx === 0 && tank.vy === 0)) continue;
        const slot = Number(slotStr);
        tanks[slot] = {
            ...tank,
            x: Math.max(0, Math.min(state.arenaWidth, tank.x + tank.vx * ticks)),
            y: Math.max(0, Math.min(state.arenaHeight, tank.y + tank.vy * ticks))
        };
        changed = true;
    }

    return changed ? { ...state, tanks } : state;
}
