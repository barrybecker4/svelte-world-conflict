import { WEB_HOCKEY_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { AiDifficulty, WebHockeyState } from '$lib/game/entities/gameTypes';
import { clampToVoronoiZone, malletHomePosition } from '$lib/game/table/geometry';
import { getStateRng, persistRngState } from '$lib/game/ai/stateRng';

interface AiConfig {
    maxSpeed: number;
    reactionLag: number;
    noise: number;
    offensive: boolean;
}

const DIFFICULTY: Record<AiDifficulty, AiConfig> = {
    easy: { maxSpeed: 220, reactionLag: 0.35, noise: 40, offensive: false },
    medium: { maxSpeed: 380, reactionLag: 0.15, noise: 18, offensive: false },
    hard: { maxSpeed: 520, reactionLag: 0.05, noise: 6, offensive: true }
};

/** Fully chase/hit inside this distance to the puck. */
const ENGAGE_NEAR = WEB_HOCKEY_CONSTANTS.MALLET_RADIUS * 4;
/** Fully calm (ready stance, no noise) beyond this distance. */
const ENGAGE_FAR = WEB_HOCKEY_CONSTANTS.TABLE_RADIUS * 0.55;
/** Ignore micro-corrections once settled on the ready target. */
const SETTLE_EPSILON = 2;

function engagementFactor(distToPuck: number): number {
    if (distToPuck <= ENGAGE_NEAR) return 1;
    if (distToPuck >= ENGAGE_FAR) return 0;
    return 1 - (distToPuck - ENGAGE_NEAR) / (ENGAGE_FAR - ENGAGE_NEAR);
}

export function processWebHockeyAI(state: WebHockeyState): void {
    if (state.phase !== 'playing') return;

    const rng = getStateRng(state);
    const dt = WEB_HOCKEY_CONSTANTS.TICK_MS / 1000;

    for (const player of state.players) {
        if (!player.isAI) continue;
        const mallet = state.mallets[player.slotIndex];
        if (!mallet?.active) continue;

        const cfg = DIFFICULTY[player.difficulty ?? 'easy'];
        const goal = state.table.goals.find(g => g.slotIndex === player.slotIndex);
        if (!goal) continue;

        let tx = state.puck.x + state.puck.vx * cfg.reactionLag;
        let ty = state.puck.y + state.puck.vy * cfg.reactionLag;

        const toPuckX = state.puck.x - goal.midX;
        const toPuckY = state.puck.y - goal.midY;
        const along = toPuckX * -goal.outwardX + toPuckY * -goal.outwardY;
        if (along < WEB_HOCKEY_CONSTANTS.TABLE_RADIUS * 0.35) {
            tx = (tx + goal.midX - goal.outwardX * 50) / 2;
            ty = (ty + goal.midY - goal.outwardY * 50) / 2;
        }

        if (cfg.offensive && along > WEB_HOCKEY_CONSTANTS.TABLE_RADIUS * 0.2) {
            let bestOpp = -1;
            let bestScore = Infinity;
            for (const p of state.players) {
                if (p.slotIndex === player.slotIndex || state.eliminated.includes(p.slotIndex)) continue;
                const sc = state.scores[p.slotIndex] ?? 0;
                if (sc < bestScore) {
                    bestScore = sc;
                    bestOpp = p.slotIndex;
                }
            }
            const og = state.table.goals.find(g => g.slotIndex === bestOpp);
            if (og) {
                tx = state.puck.x + (og.midX - state.puck.x) * 0.15;
                ty = state.puck.y + (og.midY - state.puck.y) * 0.15;
            }
        }

        const home = malletHomePosition(
            state.table,
            player.slotIndex,
            WEB_HOCKEY_CONSTANTS.MALLET_RADIUS
        );
        // Mild lateral tracking toward the puck while holding a defensive ready stance.
        const lateralX = state.puck.x - home.x;
        const lateralY = state.puck.y - home.y;
        const alongOut = lateralX * goal.outwardX + lateralY * goal.outwardY;
        const readyX = home.x + (lateralX - alongOut * goal.outwardX) * 0.2;
        const readyY = home.y + (lateralY - alongOut * goal.outwardY) * 0.2;

        const distToPuck = Math.hypot(state.puck.x - mallet.x, state.puck.y - mallet.y);
        const engage = engagementFactor(distToPuck);

        // High-frequency target noise only while actively engaging the puck.
        tx += (rng.next() - 0.5) * cfg.noise * engage;
        ty += (rng.next() - 0.5) * cfg.noise * engage;

        tx = readyX + (tx - readyX) * engage;
        ty = readyY + (ty - readyY) * engage;

        const clamped = clampToVoronoiZone(
            tx,
            ty,
            player.slotIndex,
            state.table.goals,
            WEB_HOCKEY_CONSTANTS.MALLET_RADIUS
        );

        let dx = clamped.x - mallet.x;
        let dy = clamped.y - mallet.y;
        const distLen = Math.hypot(dx, dy);
        if (engage < 0.15 && distLen < SETTLE_EPSILON) {
            mallet.vx = 0;
            mallet.vy = 0;
            continue;
        }

        // Glide into ready stance; full speed only when engaging.
        const speedScale = 0.3 + 0.7 * engage;
        const maxStep = cfg.maxSpeed * dt * speedScale;
        if (distLen > maxStep && distLen > 1e-6) {
            dx = (dx / distLen) * maxStep;
            dy = (dy / distLen) * maxStep;
        }
        mallet.vx = dx / dt;
        mallet.vy = dy / dt;
        mallet.x += dx;
        mallet.y += dy;
    }

    persistRngState(state, rng);
}
