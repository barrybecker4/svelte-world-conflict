import type { ProjectilePose } from 'multiplayer-framework/client';
import { TANK_BATTLE_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { WallSegment } from '$lib/game/entities/gameTypes';
import { clampProjectileMotionToWalls } from '$lib/game/simulation/collisions';

interface BulletCoastEntry {
    x: number;
    y: number;
    vx: number;
    vy: number;
    /** First visual pose — trail/tip must not go behind this (muzzle). */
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
/** Match framework MAX_EXTRAPOLATE_MS / tick so lookback covers late-tick coast. */
const LOOKBACK_TICKS = 5;

function clampPoseAgainstWalls(
    fromX: number,
    fromY: number,
    toX: number,
    toY: number,
    walls: WallSegment[]
): { x: number; y: number; hitWall: boolean } {
    return clampProjectileMotionToWalls(fromX, fromY, toX, toY, BULLET_R, walls);
}

function lookbackStart(target: ProjectilePose): { x: number; y: number } {
    return {
        x: target.x - target.vx * LOOKBACK_TICKS,
        y: target.y - target.vy * LOOKBACK_TICKS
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
                    let hitWall = false;
                    if (walls?.length) {
                        const start = lookbackStart(target);
                        const clamped = clampPoseAgainstWalls(start.x, start.y, x, y, walls);
                        x = clamped.x;
                        y = clamped.y;
                        hitWall = clamped.hitWall;
                    }
                    // Keep entry.vx/vy = auth velocity so wall stops are not mistaken for ricochets.
                    entry = {
                        x,
                        y,
                        vx: target.vx,
                        vy: target.vy,
                        spawnX: x,
                        spawnY: y,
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
                        const start = lookbackStart(target);
                        const clamped = clampPoseAgainstWalls(start.x, start.y, x, y, walls);
                        x = clamped.x;
                        y = clamped.y;
                        hitWall = clamped.hitWall;
                    }
                    entry.x = x;
                    entry.y = y;
                    entry.vx = target.vx;
                    entry.vy = target.vy;
                    entry.spawnX = x;
                    entry.spawnY = y;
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
                    const clamped = clampPoseAgainstWalls(prevX, prevY, entry.x, entry.y, walls);
                    entry.x = clamped.x;
                    entry.y = clamped.y;
                    hitWall = clamped.hitWall;
                }

                // Never draw the tip behind the muzzle along the shot axis.
                if (speed > 1e-6) {
                    const ux = entry.vx / speed;
                    const uy = entry.vy / speed;
                    const along =
                        (entry.x - entry.spawnX) * ux + (entry.y - entry.spawnY) * uy;
                    if (along < 0) {
                        entry.x = entry.spawnX;
                        entry.y = entry.spawnY;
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
