import type { ProjectilePose } from 'multiplayer-framework/client';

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

export interface BulletCoastSmoother {
    /** Integrate projectiles for this frame; `targets` come from snapshot sampling. */
    step(targets: ProjectilePose[], now: number, tickMs: number): ProjectilePose[];
    reset(): void;
}

/**
 * Client-only bullet motion: coast at constant velocity every rAF frame instead of
 * re-lerping A→B each sim tick (which re-anchors and looks stepped at high speed).
 *
 * Soft-corrects toward the snapshot target only when error grows large or velocity
 * changes (ricochet / stop). Gameplay/authority are unchanged.
 */
export function createBulletCoastSmoother(): BulletCoastSmoother {
    const entries = new Map<string, BulletCoastEntry>();

    return {
        reset() {
            entries.clear();
        },

        step(targets, now, tickMs) {
            if (!(tickMs > 0)) return targets;

            const alive = new Set(targets.map(t => t.id));
            for (const id of entries.keys()) {
                if (!alive.has(id)) entries.delete(id);
            }

            return targets.map(target => {
                let entry = entries.get(target.id);
                if (!entry) {
                    entry = {
                        x: target.x,
                        y: target.y,
                        vx: target.vx,
                        vy: target.vy,
                        spawnX: target.x,
                        spawnY: target.y,
                        lastNow: now
                    };
                    entries.set(target.id, entry);
                    return { ...target, x: entry.x, y: entry.y };
                }

                const dtMs = Math.max(0, Math.min(now - entry.lastNow, tickMs * 2));
                entry.lastNow = now;

                const bounced =
                    Math.abs(entry.vx - target.vx) > 1e-3 || Math.abs(entry.vy - target.vy) > 1e-3;

                if (bounced) {
                    entry.x = target.x;
                    entry.y = target.y;
                    entry.vx = target.vx;
                    entry.vy = target.vy;
                    entry.spawnX = target.x;
                    entry.spawnY = target.y;
                    return { ...target, x: entry.x, y: entry.y };
                }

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

                return { ...target, x: entry.x, y: entry.y, vx: entry.vx, vy: entry.vy };
            });
        }
    };
}
