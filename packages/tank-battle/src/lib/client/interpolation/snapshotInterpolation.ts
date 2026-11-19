import type { BulletState, TankBattleState, WallSegment } from '#lib/game/entities/gameTypes.js';
import { TANK_BATTLE_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import {
    resolveEntityRenderPose,
    resolveProjectileRenderPos,
    sampleRenderSnapshot as sampleRenderSnapshotBase,
    type EntityPose,
    type PositionSnapshot,
    type ProjectilePose,
    type TimedPositionSnapshot
} from 'multiplayer-framework/client';
import { clampProjectileMotionToWalls } from '#lib/game/simulation/collisions.js';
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

const BULLET_R = TANK_BATTLE_CONSTANTS.BULLET_RADIUS;

/**
 * Clamp sampled/extrapolated tips against walls using the last authoritative B pose
 * as the segment start. Avoids synthetic multi-tick lookback that can snap a new
 * muzzle flash onto a wall behind the tank.
 */
function clampSampledProjectilesToWalls(
    sampled: ProjectilePose[],
    authB: ProjectilePose[] | undefined,
    walls: WallSegment[]
): ProjectilePose[] {
    const byId = new Map(authB?.map(p => [p.id, p]));
    return sampled.map(p => {
        const from = byId.get(p.id);
        if (!from) {
            // Brand-new id: only clamp a single tick of travel so we never look
            // back through walls behind the barrel.
            const clamped = clampProjectileMotionToWalls(
                p.x - p.vx,
                p.y - p.vy,
                p.x,
                p.y,
                BULLET_R,
                walls
            );
            if (!clamped.hitWall) return p;
            return { ...p, x: clamped.x, y: clamped.y, vx: 0, vy: 0 };
        }
        const clamped = clampProjectileMotionToWalls(from.x, from.y, p.x, p.y, BULLET_R, walls);
        if (!clamped.hitWall) return p;
        return { ...p, x: clamped.x, y: clamped.y, vx: 0, vy: 0 };
    });
}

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

    const wallList = walls && walls.length > 0 ? walls : null;
    const projectiles = wallList
        ? clampSampledProjectilesToWalls(sampled.snapshot.projectiles, b.state.projectiles, wallList)
        : sampled.snapshot.projectiles;

    const wallCtx: BulletCoastWalls | null = wallList ? { walls: wallList } : null;

    return {
        t: sampled.t,
        snapshot: {
            ...sampled.snapshot,
            projectiles: bulletSmoother.step(projectiles, now, tickMs, wallCtx)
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
