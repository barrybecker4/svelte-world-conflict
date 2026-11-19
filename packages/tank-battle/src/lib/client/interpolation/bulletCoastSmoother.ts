import type { ProjectilePose } from 'multiplayer-framework/client';
import { TANK_BATTLE_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { WallSegment } from '#lib/game/entities/gameTypes.js';
import {
    bulletCircleRectCollision,
    clampProjectileMotionToWalls
} from '#lib/game/simulation/collisions.js';

interface BulletCoastEntry {
    x: number;
    y: number;
    vx: number;
    vy: number;
    /**
     * Earliest free-space pose along the shot (muzzle / lookback start).
     * Must never be a wall contact face — that deadlocks soft-correct.
     */
    spawnX: number;
    spawnY: number;
    lastNow: number;
}

/** Walls used to keep coasted tips from tunneling through obstacles under late ticks. */
export interface BulletCoastWalls {
    walls: WallSegment[];
}

export interface BulletCoastSmoother {
    /** Integrate projectiles for this frame; `targets` come from snapshot sampling. */
    step(
        targets: ProjectilePose[],
        now: number,
        tickMs: number,
        wallCtx?: BulletCoastWalls | null
    ): ProjectilePose[];
    reset(): void;
}

const BULLET_R = TANK_BATTLE_CONSTANTS.BULLET_RADIUS;
/** Match framework MAX_EXTRAPOLATE_MS / tick so seed lookback covers late-tick coast. */
const LOOKBACK_TICKS = 5;

/**
 * Clamp a coast step against walls. Ignores t≈0 hits so a tip sitting on a contact
 * face can soft-correct back into free space (authority lag) instead of deadlocking.
 */
function clampCoastStep(
    fromX: number,
    fromY: number,
    toX: number,
    toY: number,
    walls: WallSegment[]
): { x: number; y: number; hitWall: boolean } {
    const clamped = clampProjectileMotionToWalls(fromX, fromY, toX, toY, BULLET_R, walls);
    if (!clamped.hitWall) return clamped;

    const moved = Math.hypot(clamped.x - fromX, clamped.y - fromY);
    if (moved > 1e-6) return clamped;

    // t≈0 (already touching): allow the destination when it does not embed.
    if (!overlapsAnyWall(toX, toY, walls)) {
        return { x: toX, y: toY, hitWall: false };
    }
    return clamped;
}

function overlapsAnyWall(x: number, y: number, walls: WallSegment[]): boolean {
    for (const wall of walls) {
        if (wall.destroyed) continue;
        if (
            bulletCircleRectCollision(x, y, BULLET_R, {
                x: wall.x,
                y: wall.y,
                width: wall.width,
                height: wall.height
            })
        ) {
            return true;
        }
    }
    return false;
}

/**
 * Walk backward along velocity through free space only. Stops before crossing a
 * wall so lookback cannot jump behind a slab that sits behind the muzzle.
 */
function wallAwareLookbackStart(
    target: ProjectilePose,
    walls: WallSegment[]
): { x: number; y: number } {
    let x = target.x;
    let y = target.y;

    for (let i = 0; i < LOOKBACK_TICKS; i++) {
        const prevX = x - target.vx;
        const prevY = y - target.vy;
        const step = clampProjectileMotionToWalls(x, y, prevX, prevY, BULLET_R, walls);
        if (step.hitWall) break;
        x = prevX;
        y = prevY;
    }
    return { x, y };
}

/** Step back along -velocity until the circle is clear of walls. */
function retractUntilClear(
    x: number,
    y: number,
    vx: number,
    vy: number,
    walls: WallSegment[]
): { x: number; y: number } {
    if (!overlapsAnyWall(x, y, walls)) return { x, y };

    const speed = Math.hypot(vx, vy);
    if (speed < 1e-9) return { x, y };

    const ux = vx / speed;
    const uy = vy / speed;
    let cx = x;
    let cy = y;
    const step = BULLET_R;
    const maxSteps = LOOKBACK_TICKS * 8;
    for (let i = 0; i < maxSteps; i++) {
        cx -= ux * step;
        cy -= uy * step;
        if (!overlapsAnyWall(cx, cy, walls)) return { x: cx, y: cy };
    }
    return { x: cx, y: cy };
}

/**
 * Seed pose for a new / bounced bullet. Spawn stays in free space; lookback never
 * crosses walls behind the muzzle. Deep overdue tunnels are clamped earlier in
 * `sampleRenderSnapshot` (B→extrapolated segment).
 */
function seedAgainstWalls(
    target: ProjectilePose,
    walls: WallSegment[]
): { x: number; y: number; spawnX: number; spawnY: number; hitWall: boolean } {
    let origin = { x: target.x, y: target.y };
    if (overlapsAnyWall(origin.x, origin.y, walls)) {
        origin = retractUntilClear(origin.x, origin.y, target.vx, target.vy, walls);
    }

    const aware = wallAwareLookbackStart(
        { ...target, x: origin.x, y: origin.y },
        walls
    );
    const clamped = clampProjectileMotionToWalls(
        aware.x,
        aware.y,
        target.x,
        target.y,
        BULLET_R,
        walls
    );

    return {
        x: clamped.x,
        y: clamped.y,
        spawnX: aware.x,
        spawnY: aware.y,
        hitWall: clamped.hitWall
    };
}

/**
 * Client-only bullet motion: coast at constant velocity every rAF frame instead of
 * re-lerping A→B each sim tick (which re-anchors and looks stepped at high speed).
 *
 * Soft-corrects toward the snapshot target only when error grows large or velocity
 * changes (ricochet / stop). When walls are provided, motion is clamped so tips do
 * not tunnel through obstacles during late ticks. Gameplay/authority are unchanged.
 */
export function createBulletCoastSmoother(): BulletCoastSmoother {
    const entries = new Map<string, BulletCoastEntry>();

    return {
        reset() {
            entries.clear();
        },

        step(targets, now, tickMs, wallCtx) {
            if (!(tickMs > 0)) return targets;

            const walls = wallCtx?.walls;
            const alive = new Set(targets.map(t => t.id));
            for (const id of entries.keys()) {
                if (!alive.has(id)) entries.delete(id);
            }

            return targets.map(target => {
                let entry = entries.get(target.id);
                if (!entry) {
                    let x = target.x;
                    let y = target.y;
                    let spawnX = target.x;
                    let spawnY = target.y;
                    let hitWall = false;
                    if (walls?.length) {
                        const seeded = seedAgainstWalls(target, walls);
                        x = seeded.x;
                        y = seeded.y;
                        spawnX = seeded.spawnX;
                        spawnY = seeded.spawnY;
                        hitWall = seeded.hitWall;
                    }
                    // Keep entry.vx/vy = auth velocity so wall stops are not mistaken for ricochets.
                    entry = {
                        x,
                        y,
                        vx: target.vx,
                        vy: target.vy,
                        spawnX,
                        spawnY,
                        lastNow: now
                    };
                    entries.set(target.id, entry);
                    return {
                        ...target,
                        x: entry.x,
                        y: entry.y,
                        vx: hitWall ? 0 : entry.vx,
                        vy: hitWall ? 0 : entry.vy
                    };
                }

                const dtMs = Math.max(0, Math.min(now - entry.lastNow, tickMs * 2));
                entry.lastNow = now;

                const bounced =
                    Math.abs(entry.vx - target.vx) > 1e-3 || Math.abs(entry.vy - target.vy) > 1e-3;

                if (bounced) {
                    let x = target.x;
                    let y = target.y;
                    let hitWall = false;
                    if (walls?.length) {
                        const seeded = seedAgainstWalls(target, walls);
                        x = seeded.x;
                        y = seeded.y;
                        entry.spawnX = seeded.spawnX;
                        entry.spawnY = seeded.spawnY;
                        hitWall = seeded.hitWall;
                    } else {
                        entry.spawnX = x;
                        entry.spawnY = y;
                    }
                    entry.x = x;
                    entry.y = y;
                    entry.vx = target.vx;
                    entry.vy = target.vy;
                    return {
                        ...target,
                        x: entry.x,
                        y: entry.y,
                        vx: hitWall ? 0 : entry.vx,
                        vy: hitWall ? 0 : entry.vy
                    };
                }

                const prevX = entry.x;
                const prevY = entry.y;

                // Primary motion: wall-clock integration (smooth between 20 Hz ticks).
                entry.x += entry.vx * (dtMs / tickMs);
                entry.y += entry.vy * (dtMs / tickMs);

                // Nudge only when we drift too far from the interpolated authority sample.
                const errX = target.x - entry.x;
                const errY = target.y - entry.y;
                const err = Math.hypot(errX, errY);
                const speed = Math.hypot(entry.vx, entry.vy);
                const maxErr = Math.max(5, speed * 0.4);
                if (err > maxErr) {
                    const pull = Math.min(1, (err - maxErr) / Math.max(maxErr, 1e-6)) * 0.55;
                    entry.x += errX * pull;
                    entry.y += errY * pull;
                }

                let hitWall = false;
                if (walls?.length) {
                    let clamped = clampCoastStep(prevX, prevY, entry.x, entry.y, walls);

                    // Soft-correct blocked by a wall between tip and authority: snap to the
                    // approach-side face (cast from target toward tip) so we are not stuck
                    // on the far face until the bullet is deleted.
                    if (
                        clamped.hitWall &&
                        err > maxErr &&
                        !overlapsAnyWall(target.x, target.y, walls)
                    ) {
                        const fromTarget = clampProjectileMotionToWalls(
                            target.x,
                            target.y,
                            prevX,
                            prevY,
                            BULLET_R,
                            walls
                        );
                        if (fromTarget.hitWall) {
                            clamped = { x: fromTarget.x, y: fromTarget.y, hitWall: true };
                            if (
                                (entry.spawnX - fromTarget.x) * entry.vx +
                                    (entry.spawnY - fromTarget.y) * entry.vy >
                                0
                            ) {
                                // Spawn was on the far side — move it to free space behind face.
                                const refined = retractUntilClear(
                                    fromTarget.x -
                                        (speed > 1e-9 ? (entry.vx / speed) * BULLET_R : 0),
                                    fromTarget.y -
                                        (speed > 1e-9 ? (entry.vy / speed) * BULLET_R : 0),
                                    entry.vx,
                                    entry.vy,
                                    walls
                                );
                                entry.spawnX = refined.x;
                                entry.spawnY = refined.y;
                            }
                        }
                    }

                    entry.x = clamped.x;
                    entry.y = clamped.y;
                    hitWall = clamped.hitWall;
                }

                // Keep tip from drifting behind the muzzle, but always allow soft-correct
                // back toward the authority sample (otherwise a wall-face spawn deadlocks).
                if (speed > 1e-6) {
                    const ux = entry.vx / speed;
                    const uy = entry.vy / speed;
                    const alongTip =
                        (entry.x - entry.spawnX) * ux + (entry.y - entry.spawnY) * uy;
                    const alongTarget =
                        (target.x - entry.spawnX) * ux + (target.y - entry.spawnY) * uy;
                    const minAlong = Math.min(0, alongTarget);
                    if (alongTip < minAlong) {
                        entry.x = entry.spawnX + minAlong * ux;
                        entry.y = entry.spawnY + minAlong * uy;
                    }
                }

                entry.vx = target.vx;
                entry.vy = target.vy;

                return {
                    ...target,
                    x: entry.x,
                    y: entry.y,
                    vx: hitWall ? 0 : entry.vx,
                    vy: hitWall ? 0 : entry.vy
                };
            });
        }
    };
}
