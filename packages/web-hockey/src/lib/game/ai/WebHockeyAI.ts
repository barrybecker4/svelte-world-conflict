import { WEB_HOCKEY_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { AiDifficulty, GoalDef, WebHockeyState } from '#lib/game/entities/gameTypes.js';
import { malletHomePosition } from '#lib/game/table/buildTable.js';
import { clampToVoronoiZone } from '#lib/game/table/malletZone.js';
import { moveMallet } from '#lib/game/physics/malletContact.js';

interface AiConfig {
    maxSpeed: number;
    reactionLag: number;
    /** Slow wander amplitude (units); not per-tick white noise. */
    noise: number;
    offensive: boolean;
}

const DIFFICULTY: Record<AiDifficulty, AiConfig> = {
    easy: { maxSpeed: 220, reactionLag: 0.35, noise: 14, offensive: false },
    medium: { maxSpeed: 380, reactionLag: 0.15, noise: 7, offensive: false },
    hard: { maxSpeed: 520, reactionLag: 0.05, noise: 3, offensive: true }
};

/** Fully chase/hit inside this distance to the puck. */
const ENGAGE_NEAR = WEB_HOCKEY_CONSTANTS.MALLET_RADIUS * 4;
/** Fully calm (ready stance, no noise) beyond this distance. */
const ENGAGE_FAR = WEB_HOCKEY_CONSTANTS.TABLE_RADIUS * 0.55;
/** Ignore micro-corrections once settled on the ready target. */
const SETTLE_EPSILON = 3;
/** Larger deadband while waiting so far-puck ready drift does not twitch. */
const SETTLE_EPSILON_IDLE = 10;
/** Peak lateral ready offset as a fraction of home→puck lateral. */
const READY_LATERAL_GAIN = 0.18;
/** Own-zone floor: contest without snapping to full engage (noise/speed). */
const OWN_ZONE_ENGAGE_FLOOR = 0.5;
/** How far "behind" the puck to stand for a clear strike. */
const STRIKE_STANDOFF =
    WEB_HOCKEY_CONSTANTS.MALLET_RADIUS + WEB_HOCKEY_CONSTANTS.PUCK_RADIUS + 6;
/** Lateral clearance when circling around a wrong-sided puck. */
const FLANK_CLEARANCE = WEB_HOCKEY_CONSTANTS.MALLET_RADIUS * 2.6;
/** Puck this close to own goal mouth ⇒ prefer a wall sweep over "get behind". */
const WALL_PIN_DEPTH =
    WEB_HOCKEY_CONSTANTS.MALLET_RADIUS + WEB_HOCKEY_CONSTANTS.PUCK_RADIUS + 8;

function engagementFactor(distToPuck: number): number {
    if (distToPuck <= ENGAGE_NEAR) return 1;
    if (distToPuck >= ENGAGE_FAR) return 0;
    return 1 - (distToPuck - ENGAGE_NEAR) / (ENGAGE_FAR - ENGAGE_NEAR);
}

/** True when the puck is closer to our goal than any other (our defensive half). */
export function isPuckInOwnZone(
    puckX: number,
    puckY: number,
    ownSlot: number,
    goals: GoalDef[]
): boolean {
    const own = goals.find(g => g.slotIndex === ownSlot && !g.sealed);
    if (!own) return false;
    const ownDist = Math.hypot(puckX - own.midX, puckY - own.midY);
    for (const g of goals) {
        if (g.slotIndex === ownSlot || g.sealed) continue;
        if (Math.hypot(puckX - g.midX, puckY - g.midY) < ownDist) return false;
    }
    return true;
}

/** Offensive: lowest-score unsealed opponent Goal; else clear away from own Goal. */
export function pickShotTarget(
    state: WebHockeyState,
    ownSlot: number,
    ownGoal: GoalDef,
    offensive: boolean
): { x: number; y: number } {
    if (offensive) {
        let bestOpp = -1;
        let bestScore = Infinity;
        for (const p of state.players) {
            if (p.slotIndex === ownSlot || state.eliminated.includes(p.slotIndex)) continue;
            const og = state.table.goals.find(g => g.slotIndex === p.slotIndex);
            if (!og || og.sealed) continue;
            const sc = state.scores[p.slotIndex] ?? 0;
            if (sc < bestScore) {
                bestScore = sc;
                bestOpp = p.slotIndex;
            }
        }
        const og = state.table.goals.find(g => g.slotIndex === bestOpp);
        if (og) return { x: og.midX, y: og.midY };
    }
    // Default: clear away from own goal (toward table center / opponents).
    return {
        x: state.table.centerX - ownGoal.outwardX * WEB_HOCKEY_CONSTANTS.TABLE_RADIUS,
        y: state.table.centerY - ownGoal.outwardY * WEB_HOCKEY_CONSTANTS.TABLE_RADIUS
    };
}

function puckDepthFromOwnGoal(puckX: number, puckY: number, goal: GoalDef): number {
    // Distance from goal mouth into the table (positive when puck is in play).
    return -((puckX - goal.midX) * goal.outwardX + (puckY - goal.midY) * goal.outwardY);
}

/**
 * Approach from behind the puck, then charge through once lined up.
 * If the mallet is on the wrong side (between puck and target), circle out wide
 * first, then settle behind — never cut through the puck or park in front of it.
 */
export function computeStrikeApproach(
    puckX: number,
    puckY: number,
    malletX: number,
    malletY: number,
    targetX: number,
    targetY: number,
    ownGoal: GoalDef,
    tableCenterX: number,
    tableCenterY: number
): { x: number; y: number; flanking: boolean; striking: boolean } {
    let shotX = targetX - puckX;
    let shotY = targetY - puckY;
    const shotLen = Math.hypot(shotX, shotY);
    if (shotLen < 1e-6) {
        return { x: puckX, y: puckY, flanking: false, striking: false };
    }
    shotX /= shotLen;
    shotY /= shotLen;

    const along = (malletX - puckX) * shotX + (malletY - puckY) * shotY;
    const lateral = (malletX - puckX) * -shotY + (malletY - puckY) * shotX;
    const dist = Math.hypot(malletX - puckX, malletY - puckY);
    const behindX = puckX - shotX * STRIKE_STANDOFF;
    const behindY = puckY - shotY * STRIKE_STANDOFF;
    const alignTol = WEB_HOCKEY_CONSTANTS.MALLET_RADIUS * 1.5;

    // Slightly past the puck line still counts as a follow-through so we do not
    // flip into flanking mid-swing (that oscillation reads as mallet jitter).
    const followThrough =
        along < WEB_HOCKEY_CONSTANTS.MALLET_RADIUS * 0.85 &&
        Math.abs(lateral) < alignTol &&
        dist < STRIKE_STANDOFF * 2.4;

    if (along <= 0 || followThrough) {
        // Charge through when aligned and in range. Behind waypoint only when
        // far/off-line — parking at behind then flipping to strike caused tremble.
        if (Math.abs(lateral) < alignTol && dist < STRIKE_STANDOFF * 2.8) {
            return {
                x: puckX + shotX * STRIKE_STANDOFF,
                y: puckY + shotY * STRIKE_STANDOFF,
                flanking: false,
                striking: true
            };
        }
        return { x: behindX, y: behindY, flanking: false, striking: false };
    }

    // Wrong side (in front of the puck along the shot). Circle toward table center
    // so the chosen side is stable and we don't flank into a wall.
    const perpX = -shotY;
    const perpY = shotX;
    const toCenterX = tableCenterX - puckX;
    const toCenterY = tableCenterY - puckY;
    const centerSide = toCenterX * perpX + toCenterY * perpY;
    const side = centerSide >= 0 ? 1 : -1;
    // If dead on the center line, pick a deterministic side from seat index.
    const flankSide = Math.abs(centerSide) < 1 ? (ownGoal.slotIndex % 2 === 0 ? 1 : -1) : side;

    const depth = puckDepthFromOwnGoal(puckX, puckY, ownGoal);
    if (depth < WALL_PIN_DEPTH) {
        // Puck against our end — cannot stand wall-side of it. Close on the puck
        // with a tangent bias toward center; separation knocks it free.
        let tangentX = -ownGoal.outwardY;
        let tangentY = ownGoal.outwardX;
        if (toCenterX * tangentX + toCenterY * tangentY < 0) {
            tangentX = -tangentX;
            tangentY = -tangentY;
        }
        return {
            x: puckX + tangentX * WEB_HOCKEY_CONSTANTS.PUCK_RADIUS,
            y: puckY + tangentY * WEB_HOCKEY_CONSTANTS.PUCK_RADIUS,
            flanking: true,
            striking: false
        };
    }

    const absLat = Math.abs(lateral);
    // Phase 1: step out sideways first so we don't cut through the puck.
    if (absLat < FLANK_CLEARANCE * 0.85) {
        return {
            x: puckX + perpX * flankSide * FLANK_CLEARANCE,
            y: puckY + perpY * flankSide * FLANK_CLEARANCE,
            flanking: true,
            striking: false
        };
    }
    // Phase 2: commit behind onto the strike side, then charge-through takes over.
    return {
        x: behindX + perpX * flankSide * WEB_HOCKEY_CONSTANTS.MALLET_RADIUS,
        y: behindY + perpY * flankSide * WEB_HOCKEY_CONSTANTS.MALLET_RADIUS,
        flanking: true,
        striking: false
    };
}

export function processWebHockeyAI(state: WebHockeyState): void {
    if (state.phase !== 'playing') return;

    const dt = WEB_HOCKEY_CONSTANTS.TICK_MS / 1000;
    const timeSec = state.tick * dt;

    for (const player of state.players) {
        if (!player.isAI) continue;
        const mallet = state.mallets[player.slotIndex];
        if (!mallet?.active) continue;

        const cfg = DIFFICULTY[player.difficulty ?? 'easy'];
        const goal = state.table.goals.find(g => g.slotIndex === player.slotIndex);
        if (!goal) continue;

        const predX = state.puck.x + state.puck.vx * cfg.reactionLag;
        const predY = state.puck.y + state.puck.vy * cfg.reactionLag;

        const shotTarget = pickShotTarget(state, player.slotIndex, goal, cfg.offensive);
        const approach = computeStrikeApproach(
            predX,
            predY,
            mallet.x,
            mallet.y,
            shotTarget.x,
            shotTarget.y,
            goal,
            state.table.centerX,
            state.table.centerY
        );

        let tx = approach.x;
        let ty = approach.y;

        // When deep in our own end and not already attacking, sag toward the crease.
        const toPuckX = state.puck.x - goal.midX;
        const toPuckY = state.puck.y - goal.midY;
        const along = toPuckX * -goal.outwardX + toPuckY * -goal.outwardY;
        if (
            !approach.flanking &&
            !approach.striking &&
            along < WEB_HOCKEY_CONSTANTS.TABLE_RADIUS * 0.35
        ) {
            tx = (tx + goal.midX - goal.outwardX * 50) / 2;
            ty = (ty + goal.midY - goal.outwardY * 50) / 2;
        }

        const home = malletHomePosition(
            state.table,
            player.slotIndex,
            WEB_HOCKEY_CONSTANTS.MALLET_RADIUS
        );
        // Ready stance tracks laterally only as the puck nears home — far play stays still.
        const distHomeToPuck = Math.hypot(state.puck.x - home.x, state.puck.y - home.y);
        const readyTrack = engagementFactor(distHomeToPuck);
        const lateralX = state.puck.x - home.x;
        const lateralY = state.puck.y - home.y;
        const alongOut = lateralX * goal.outwardX + lateralY * goal.outwardY;
        const readyX =
            home.x + (lateralX - alongOut * goal.outwardX) * READY_LATERAL_GAIN * readyTrack;
        const readyY =
            home.y + (lateralY - alongOut * goal.outwardY) * READY_LATERAL_GAIN * readyTrack;

        const distToPuck = Math.hypot(state.puck.x - mallet.x, state.puck.y - mallet.y);
        // Flank / strike must fully engage — ready-stance blend otherwise cancels the hit.
        // Own-zone puck must be contested: otherwise easy AI idles at home after a
        // faceoff drift stops beyond ENGAGE_FAR and the rally is dead.
        let engage =
            approach.flanking || approach.striking ? 1 : engagementFactor(distToPuck);
        if (
            engage < OWN_ZONE_ENGAGE_FLOOR &&
            isPuckInOwnZone(state.puck.x, state.puck.y, player.slotIndex, state.table.goals)
        ) {
            engage = OWN_ZONE_ENGAGE_FLOOR;
        }

        // Slow continuous wander (not per-tick white noise) — keeps "imperfection"
        // without high-frequency mallet shake.
        const wander = cfg.noise * engage * engage;
        const phase = player.slotIndex * 2.15;
        tx += Math.sin(timeSec * 1.55 + phase) * wander;
        ty += Math.cos(timeSec * 1.25 + phase * 0.7) * wander;

        tx = readyX + (tx - readyX) * engage;
        ty = readyY + (ty - readyY) * engage;

        const clamped = clampToVoronoiZone(
            tx,
            ty,
            player.slotIndex,
            state.table,
            WEB_HOCKEY_CONSTANTS.MALLET_RADIUS
        );

        // Low-pass the pursuit point so mode changes and wander ease in.
        const aimFollow = approach.striking ? 1 : approach.flanking ? 0.55 : 0.14 + 0.4 * engage;
        if (mallet.aimX === undefined || mallet.aimY === undefined) {
            mallet.aimX = mallet.x;
            mallet.aimY = mallet.y;
        }
        mallet.aimX += (clamped.x - mallet.aimX) * aimFollow;
        mallet.aimY += (clamped.y - mallet.aimY) * aimFollow;

        let dx = mallet.aimX - mallet.x;
        let dy = mallet.aimY - mallet.y;
        const distLen = Math.hypot(dx, dy);
        const settleEps = engage < 0.25 ? SETTLE_EPSILON_IDLE : SETTLE_EPSILON;
        if (!approach.striking && !approach.flanking && distLen < settleEps) {
            mallet.vx = 0;
            mallet.vy = 0;
            continue;
        }

        // Glide into ready stance; full speed only when engaging / flanking.
        const speedScale = approach.striking ? 1 : 0.1 + 0.9 * engage;
        const maxStep = cfg.maxSpeed * dt * speedScale;
        if (distLen > maxStep && distLen > 1e-6) {
            dx = (dx / distLen) * maxStep;
            dy = (dy / distLen) * maxStep;
        }

        // Velocity blend softens direction flips; strikes stay nearly direct.
        const desiredVx = dx / dt;
        const desiredVy = dy / dt;
        const velBlend = approach.striking ? 0.92 : approach.flanking ? 0.55 : 0.22 + 0.45 * engage;
        const vx = mallet.vx + (desiredVx - mallet.vx) * velBlend;
        const vy = mallet.vy + (desiredVy - mallet.vy) * velBlend;
        const stepX = vx * dt;
        const stepY = vy * dt;
        moveMallet(state, player.slotIndex, mallet.x + stepX, mallet.y + stepY, { vx, vy });
    }
}
