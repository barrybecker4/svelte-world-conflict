import { WEB_HOCKEY_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { WebHockeyState } from '#lib/game/entities/gameTypes.js';
import { clampToVoronoiZone } from '#lib/game/table/malletZone.js';
import { beginFaceoff } from '#lib/game/simulation/faceoff.js';

/** Puck slower than this (px/s) counts as stopped. */
export const DEAD_PUCK_SPEED = 20;
/** How long a stopped puck may sit before it is nudged or restarted (including in a reachable zone). */
export const DEAD_PUCK_TICKS = 3 * WEB_HOCKEY_CONSTANTS.TICK_RATE_HZ;
export const DEAD_PUCK_NUDGE_SPEED = 160;

/**
 * Puck straddles or sits just in front of an open goal mouth. Only that goal's owner can reach it
 * there, and any touch pushes it in for an own goal, so play would otherwise stall.
 */
export function isPuckInCrease(state: WebHockeyState): boolean {
    const pr = WEB_HOCKEY_CONSTANTS.PUCK_RADIUS;
    const mr = WEB_HOCKEY_CONSTANTS.MALLET_RADIUS;
    const { x, y } = state.puck;
    return state.table.goals.some(g => {
        if (g.sealed) return false;
        const mouthHalf = Math.hypot(g.bx - g.ax, g.by - g.ay) / 2;
        const ux = (g.bx - g.ax) / (2 * mouthHalf || 1);
        const uy = (g.by - g.ay) / (2 * mouthHalf || 1);
        const lateral = (x - g.midX) * ux + (y - g.midY) * uy;
        const along = (x - g.midX) * g.outwardX + (y - g.midY) * g.outwardY;
        return Math.abs(lateral) <= mouthHalf + pr && along > -(pr + mr);
    });
}

/** Some active mallet can touch the puck from inside its own zone. */
export function isPuckReachable(state: WebHockeyState): boolean {
    const pr = WEB_HOCKEY_CONSTANTS.PUCK_RADIUS;
    const mr = WEB_HOCKEY_CONSTANTS.MALLET_RADIUS;
    const { x, y } = state.puck;
    return Object.values(state.mallets).some(m => {
        if (!m.active) return false;
        const p = clampToVoronoiZone(x, y, m.slotIndex, state.table, mr);
        return Math.hypot(p.x - x, p.y - y) < pr + mr;
    });
}

/**
 * Dead-puck rule, applied after DEAD_PUCK_TICKS of a nearly stopped puck:
 * - stuck in a goal crease → face-off restart (no score); a push would bounce off the owner's
 *   mallet straight back into that goal,
 * - otherwise (reachable or not) → gentle push toward the table center so idle/AFK zones
 *   cannot stall a match indefinitely.
 * Returns what happened.
 */
export function applyDeadPuckRule(state: WebHockeyState): 'none' | 'faceoff' | 'nudge' {
    const puck = state.puck;
    if (Math.hypot(puck.vx, puck.vy) > DEAD_PUCK_SPEED) {
        state.puckStillTicks = 0;
        return 'none';
    }

    const still = Math.min((state.puckStillTicks ?? 0) + 1, DEAD_PUCK_TICKS);
    state.puckStillTicks = still;
    if (still < DEAD_PUCK_TICKS) return 'none';

    if (isPuckInCrease(state)) {
        beginFaceoff(state);
        return 'faceoff';
    }

    let dx = state.table.centerX - puck.x;
    let dy = state.table.centerY - puck.y;
    const len = Math.hypot(dx, dy);
    if (len < 1e-6) {
        dx = 0;
        dy = 1;
    } else {
        dx /= len;
        dy /= len;
    }
    puck.vx = dx * DEAD_PUCK_NUDGE_SPEED;
    puck.vy = dy * DEAD_PUCK_NUDGE_SPEED;
    // Nobody earned this push; a goal before the next touch is not credited.
    state.lastTouchSlot = null;
    state.puckStillTicks = 0;
    return 'nudge';
}
