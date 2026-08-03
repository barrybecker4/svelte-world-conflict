import type { BulletState, TankBattleState, WallSegment } from '$lib/game/entities/gameTypes';
import {
    resolveEntityRenderPose,
    resolveProjectileRenderPos,
    sampleRenderSnapshot as sampleRenderSnapshotBase,
    type EntityPose,
    type PositionSnapshot,
    type TimedPositionSnapshot
} from 'multiplayer-framework/client';
import {
    createBulletCoastSmoother,
    type BulletCoastSmoother,
    type BulletCoastWalls
} from './bulletCoastSmoother';

export type { PositionSnapshot, RenderPositionsRef, TimedPositionSnapshot } from 'multiplayer-framework/client';
export type { BulletCoastSmoother, BulletCoastWalls } from './bulletCoastSmoother';

export {
    advanceRenderSnapshots,
    createRenderPositionsRef,
    lerpPositionSnapshot,
    resolveEntityRenderPose as resolveTankRenderPose,
    resolveLerpStartSnapshot,
    resolveProjectileRenderPos as resolveBulletRenderPos
} from 'multiplayer-framework/client';

export { createBulletCoastSmoother } from './bulletCoastSmoother';

/**
 * Sample A/B poses, then coast bullets on wall-clock velocity so they do not
 * re-anchor to 20 Hz tick endpoints every frame.
 * When `walls` are provided, coast/extrapolate tips are clamped to wall faces.
 */
export function sampleRenderSnapshot(
    a: TimedPositionSnapshot | null,
    b: TimedPositionSnapshot,
    now: number,
    tickMs: number,
    bulletSmoother?: BulletCoastSmoother | null,
    walls?: WallSegment[] | null
): { snapshot: PositionSnapshot; t: number } {
    const sampled = sampleRenderSnapshotBase(a, b, now, tickMs);
    if (!bulletSmoother) return sampled;

    const wallCtx: BulletCoastWalls | null =
        walls && walls.length > 0 ? { walls } : null;

    return {
        t: sampled.t,
        snapshot: {
            ...sampled.snapshot,
            projectiles: bulletSmoother.step(sampled.snapshot.projectiles, now, tickMs, wallCtx)
        }
    };
}

/** Extract render positions from an authoritative game state. */
export function stateToPositionSnapshot(state: TankBattleState): PositionSnapshot {
    const entities: Record<number, EntityPose> = {};
    for (const [slotStr, tank] of Object.entries(state.tanks)) {
        entities[Number(slotStr)] = {
            x: tank.x,
            y: tank.y,
            angle: tank.angle,
            vx: tank.vx,
            vy: tank.vy
        };
    }
    return {
        tick: state.tick,
        entities,
        projectiles: state.bullets.map(b => ({ id: b.id, x: b.x, y: b.y, vx: b.vx, vy: b.vy }))
    };
}

/** Overlay interpolated positions onto authoritative state for rendering only. */
export function mergeRenderState(eventState: TankBattleState, position: PositionSnapshot): TankBattleState {
    const tanks = { ...eventState.tanks };
    for (const [slotStr, tank] of Object.entries(eventState.tanks)) {
        const slot = Number(slotStr);
        tanks[slot] = { ...tank, ...resolveEntityRenderPose(tank, slot, position) };
    }

    const bullets = eventState.bullets.map((bullet: BulletState) => ({
        ...bullet,
        ...resolveProjectileRenderPos(bullet, position)
    }));

    return { ...eventState, tanks, bullets };
}
