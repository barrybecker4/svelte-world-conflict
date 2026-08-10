import { WEB_HOCKEY_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { AiDifficulty, WebHockeyState } from '$lib/game/entities/gameTypes';
import { clampToVoronoiZone } from '$lib/game/table/geometry';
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

        tx += (rng.next() - 0.5) * cfg.noise;
        ty += (rng.next() - 0.5) * cfg.noise;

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
        const maxStep = cfg.maxSpeed * dt;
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
