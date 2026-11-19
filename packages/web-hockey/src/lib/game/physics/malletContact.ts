import { WEB_HOCKEY_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type {
    MalletState,
    PuckState,
    TableGeometry,
    WebHockeyState
} from '#lib/game/entities/gameTypes.js';
import { clampToVoronoiZone } from '#lib/game/table/malletZone.js';
import { pointInPolygon } from '#lib/game/physics/puckPhysics.js';
import { clampSpeed } from '#lib/game/physics/clampSpeed.js';

export interface MalletHit {
    slotIndex: number;
    closingSpeed: number;
    nx: number;
    ny: number;
    malletVx: number;
    malletVy: number;
}

/** Find mallet–puck overlaps; pick highest closing speed. */
export function findWinningMalletHit(
    puck: PuckState,
    mallets: MalletState[],
    puckRadius: number,
    malletRadius: number
): MalletHit | null {
    const sumR = puckRadius + malletRadius;
    let best: MalletHit | null = null;

    for (const m of mallets) {
        if (!m.active) continue;
        const dx = puck.x - m.x;
        const dy = puck.y - m.y;
        const d = Math.hypot(dx, dy);
        if (d >= sumR || d < 1e-9) continue;
        const nx = dx / d;
        const ny = dy / d;
        const relVx = puck.vx - m.vx;
        const relVy = puck.vy - m.vy;
        const closing = -(relVx * nx + relVy * ny);
        if (!best || closing > best.closingSpeed) {
            best = {
                slotIndex: m.slotIndex,
                closingSpeed: closing,
                nx,
                ny,
                malletVx: m.vx,
                malletVy: m.vy
            };
        }
    }
    return best;
}

export function applyMalletImpulse(puck: PuckState, hit: MalletHit): void {
    puck.x += hit.nx * 0.5;
    puck.y += hit.ny * 0.5;

    const vn = puck.vx * hit.nx + puck.vy * hit.ny;
    const mn = hit.malletVx * hit.nx + hit.malletVy * hit.ny;
    const boost = Math.max(mn, mn * 0.5 - vn);
    const newVn = Math.max(boost, mn + Math.abs(mn - vn) * 0.35);
    puck.vx += (newVn - vn) * hit.nx;
    puck.vy += (newVn - vn) * hit.ny;

    const clamped = clampSpeed(puck.vx, puck.vy, WEB_HOCKEY_CONSTANTS.MAX_PUCK_SPEED);
    puck.vx = clamped.vx;
    puck.vy = clamped.vy;
}

/**
 * If the mallet overlaps the puck with enough closing speed, apply impulse and
 * separate. Returns the closing speed when a hit was applied, else null.
 */
export function resolveMalletPuckContact(
    puck: PuckState,
    mallet: MalletState,
    table: TableGeometry,
    puckRadius: number = WEB_HOCKEY_CONSTANTS.PUCK_RADIUS,
    malletRadius: number = WEB_HOCKEY_CONSTANTS.MALLET_RADIUS
): number | null {
    const hit = findWinningMalletHit(puck, [mallet], puckRadius, malletRadius);
    if (!hit || hit.closingSpeed < WEB_HOCKEY_CONSTANTS.MALLET_CONTACT_CLOSING_TOLERANCE) {
        return null;
    }

    applyMalletImpulse(puck, hit);
    separatePuckFromMallet(puck, mallet, table, puckRadius, malletRadius);
    return hit.closingSpeed;
}

function separatePuckFromMallet(
    puck: PuckState,
    mallet: MalletState,
    table: TableGeometry,
    puckRadius: number,
    malletRadius: number
): void {
    const dx = puck.x - mallet.x;
    const dy = puck.y - mallet.y;
    const d = Math.hypot(dx, dy) || 1;
    const need = puckRadius + malletRadius;
    if (d >= need) return;

    let sepX = dx / d;
    let sepY = dy / d;
    const trialX = mallet.x + sepX * need;
    const trialY = mallet.y + sepY * need;
    if (!pointInPolygon(trialX, trialY, table.vertices)) {
        const toCx = table.centerX - puck.x;
        const toCy = table.centerY - puck.y;
        const clen = Math.hypot(toCx, toCy) || 1;
        sepX = toCx / clen;
        sepY = toCy / clen;
    }
    puck.x = mallet.x + sepX * need;
    puck.y = mallet.y + sepY * need;
}

/**
 * Move a kinematic mallet from its current pose to (toX, toY), sweeping so a
 * fast flick cannot tunnel through the puck between discrete samples.
 * Returns the strongest closing speed from any contact along the path.
 */
export function sweepMalletMove(
    puck: PuckState,
    mallet: MalletState,
    toX: number,
    toY: number,
    table: TableGeometry,
    puckRadius: number = WEB_HOCKEY_CONSTANTS.PUCK_RADIUS,
    malletRadius: number = WEB_HOCKEY_CONSTANTS.MALLET_RADIUS
): number {
    const fromX = mallet.x;
    const fromY = mallet.y;
    const dist = Math.hypot(toX - fromX, toY - fromY);
    const stepLen = (puckRadius + malletRadius) * 0.4;
    const steps = Math.max(1, Math.ceil(dist / stepLen));

    let maxClosing = 0;
    for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        mallet.x = fromX + (toX - fromX) * t;
        mallet.y = fromY + (toY - fromY) * t;
        const closing = resolveMalletPuckContact(puck, mallet, table, puckRadius, malletRadius);
        if (closing !== null) maxClosing = Math.max(maxClosing, closing);
    }

    mallet.x = toX;
    mallet.y = toY;
    const closing = resolveMalletPuckContact(puck, mallet, table, puckRadius, malletRadius);
    if (closing !== null) maxClosing = Math.max(maxClosing, closing);
    return maxClosing;
}

/**
 * Clamp Mallet to its zone, set velocity, and when playing sweep so contact cannot tunnel.
 * Sets lastTouchSlot when a hit lands. Returns max closing speed (0 if none / not playing).
 */
export function moveMallet(
    state: WebHockeyState,
    slotIndex: number,
    targetX: number,
    targetY: number,
    velocity?: { vx: number; vy: number }
): number {
    const m = state.mallets[slotIndex];
    if (!m?.active) return 0;

    const clamped = clampToVoronoiZone(
        targetX,
        targetY,
        slotIndex,
        state.table,
        WEB_HOCKEY_CONSTANTS.MALLET_RADIUS
    );

    const dt = WEB_HOCKEY_CONSTANTS.TICK_MS / 1000;
    if (velocity) {
        m.vx = velocity.vx;
        m.vy = velocity.vy;
    } else {
        m.vx = (clamped.x - m.x) / dt;
        m.vy = (clamped.y - m.y) / dt;
    }

    if (state.phase !== 'playing') {
        m.x = clamped.x;
        m.y = clamped.y;
        return 0;
    }

    const closing = sweepMalletMove(state.puck, m, clamped.x, clamped.y, state.table);
    if (closing > 0) {
        state.lastTouchSlot = slotIndex;
    }
    return closing;
}

export interface SpeculateMalletHitResult {
    puck: PuckState;
    malletX: number;
    malletY: number;
    closing: number;
}

/**
 * Client prediction using the same clamp → sweep → contact path as authority.
 * Does not mutate `state`. Starts the mallet at `from`, sweeps to the sample target.
 */
export function speculateMalletHit(
    state: WebHockeyState,
    slotIndex: number,
    from: { x: number; y: number },
    targetX: number,
    targetY: number,
    velocity?: { vx: number; vy: number },
    puckOverride?: PuckState | null
): SpeculateMalletHitResult | null {
    const source = state.mallets[slotIndex];
    if (!source?.active || state.phase !== 'playing') return null;

    const working: WebHockeyState = {
        ...state,
        puck: { ...(puckOverride ?? state.puck) },
        mallets: {
            ...state.mallets,
            [slotIndex]: { ...source, x: from.x, y: from.y }
        }
    };

    const closing = moveMallet(working, slotIndex, targetX, targetY, velocity);
    const moved = working.mallets[slotIndex];
    if (!moved) return null;

    return {
        puck: { ...working.puck },
        malletX: moved.x,
        malletY: moved.y,
        closing
    };
}
