import type { BulletState, TankBattleState, TankState } from '$lib/game/entities/gameTypes';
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

export interface TankRenderPose {
    x: number;
    y: number;
    angle: number;
    vx: number;
    vy: number;
}

/** Resolve tank draw pose from authoritative state and optional interpolated positions. */
export function resolveTankRenderPose(
    tank: TankState,
    slot: number,
    positions: PositionSnapshot | null | undefined
): TankRenderPose {
    const pos = positions?.tanks[slot];
    if (!pos) {
        return { x: tank.x, y: tank.y, angle: tank.angle, vx: tank.vx, vy: tank.vy };
    }
    return { x: pos.x, y: pos.y, angle: pos.angle, vx: pos.vx, vy: pos.vy };
}

/** Resolve bullet draw position from authoritative state and optional interpolated positions. */
export function resolveBulletRenderPos(
    bullet: BulletState,
    positions: PositionSnapshot | null | undefined
): { x: number; y: number } {
    const pos = positions?.bullets.find(b => b.id === bullet.id);
    return pos ? { x: pos.x, y: pos.y } : { x: bullet.x, y: bullet.y };
}

/** Overlay interpolated positions onto authoritative state for rendering only. */
export function mergeRenderState(
    eventState: TankBattleState,
    position: PositionSnapshot
): TankBattleState {
    const tanks = { ...eventState.tanks };
    for (const [slotStr, tank] of Object.entries(eventState.tanks)) {
        const slot = Number(slotStr);
        tanks[slot] = { ...tank, ...resolveTankRenderPose(tank, slot, position) };
    }

    const bullets = eventState.bullets.map(bullet => ({
        ...bullet,
        ...resolveBulletRenderPos(bullet, position)
    }));

    return { ...eventState, tanks, bullets };
}

/** Mutable holder updated by the render loop without triggering Svelte reactivity. */
export interface RenderPositionsRef {
    current: PositionSnapshot | null;
}

export function createRenderPositionsRef(): RenderPositionsRef {
    return { current: null };
}
