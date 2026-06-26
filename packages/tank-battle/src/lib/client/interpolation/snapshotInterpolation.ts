import type { TankBattleState } from '$lib/game/entities/gameTypes';
import { TANK_BATTLE_CONSTANTS } from '$lib/game/constants/gameConstants';
import { lerp, lerpAngle } from 'multiplayer-framework/shared';

export interface PositionSnapshotTank {
    x: number;
    y: number;
    angle: number;
    vx: number;
    vy: number;
}

export interface PositionSnapshotBullet {
    id: string;
    x: number;
    y: number;
}

export interface PositionSnapshot {
    tick: number;
    tanks: Record<number, PositionSnapshotTank>;
    bullets: PositionSnapshotBullet[];
}

function lerpBullets(
    bulletsA: PositionSnapshotBullet[],
    bulletsB: PositionSnapshotBullet[],
    t: number
): PositionSnapshotBullet[] {
    const indexA = new Map<string, PositionSnapshotBullet>();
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

/** Lerp tank/bullet positions between two position snapshots. */
export function lerpPositionSnapshot(a: PositionSnapshot, b: PositionSnapshot, t: number): PositionSnapshot {
    const tanks: Record<number, PositionSnapshotTank> = {};
    for (const [slotStr, tankB] of Object.entries(b.tanks)) {
        const slot = Number(slotStr);
        const tankA = a.tanks[slot];
        if (!tankA) {
            tanks[slot] = { ...tankB };
            continue;
        }
        tanks[slot] = {
            x: lerp(tankA.x, tankB.x, t),
            y: lerp(tankA.y, tankB.y, t),
            angle: lerpAngle(tankA.angle, tankB.angle, t),
            vx: lerp(tankA.vx, tankB.vx, t),
            vy: lerp(tankA.vy, tankB.vy, t)
        };
    }

    return {
        tick: b.tick,
        tanks,
        bullets: lerpBullets(a.bullets, b.bullets, t)
    };
}

/**
 * Extrapolates tanks forward using their last-known velocity (death already zeroes vx/vy,
 * so no separate alive check is needed here). Applied only after the normal lerp window ends
 * (when the next server update is overdue) so it doesn't double-count movement during
 * interpolation. Capped at 3 ticks (150 ms) to avoid large mispredictions on long outages.
 */
export function extrapolatePositionSnapshot(
    snapshot: PositionSnapshot,
    elapsedMs: number,
    arenaWidth: number,
    arenaHeight: number
): PositionSnapshot {
    const ticks = Math.min(elapsedMs / TANK_BATTLE_CONSTANTS.TICK_MS, 3);
    if (ticks <= 0) return snapshot;

    const tanks = { ...snapshot.tanks };
    let changed = false;

    for (const [slotStr, tank] of Object.entries(snapshot.tanks)) {
        if (tank.vx === 0 && tank.vy === 0) continue;
        const slot = Number(slotStr);
        tanks[slot] = {
            ...tank,
            x: Math.max(0, Math.min(arenaWidth, tank.x + tank.vx * ticks)),
            y: Math.max(0, Math.min(arenaHeight, tank.y + tank.vy * ticks))
        };
        changed = true;
    }

    return changed ? { ...snapshot, tanks } : snapshot;
}

/** Extract render positions from an authoritative game state. */
export function stateToPositionSnapshot(state: TankBattleState): PositionSnapshot {
    const tanks: Record<number, PositionSnapshotTank> = {};
    for (const [slotStr, tank] of Object.entries(state.tanks)) {
        tanks[Number(slotStr)] = {
            x: tank.x,
            y: tank.y,
            angle: tank.angle,
            vx: tank.vx,
            vy: tank.vy
        };
    }
    return {
        tick: state.tick,
        tanks,
        bullets: state.bullets.map(b => ({ id: b.id, x: b.x, y: b.y }))
    };
}

/** Overlay interpolated positions onto authoritative state for rendering only. */
export function mergeRenderState(
    eventState: TankBattleState,
    position: PositionSnapshot
): TankBattleState {
    const tanks = { ...eventState.tanks };
    for (const [slotStr, tank] of Object.entries(eventState.tanks)) {
        const slot = Number(slotStr);
        const pos = position.tanks[slot];
        if (pos) {
            tanks[slot] = { ...tank, x: pos.x, y: pos.y, angle: pos.angle, vx: pos.vx, vy: pos.vy };
        }
    }

    const eventBulletsById = new Map(eventState.bullets.map(b => [b.id, b]));
    const bullets = position.bullets.map(b => {
        const existing = eventBulletsById.get(b.id);
        return existing ? { ...existing, x: b.x, y: b.y } : existing!;
    }).filter(Boolean);

    return { ...eventState, tanks, bullets };
}
