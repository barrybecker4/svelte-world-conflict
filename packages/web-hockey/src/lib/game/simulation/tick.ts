import { WEB_HOCKEY_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { WebHockeyState } from '$lib/game/entities/gameTypes';
import { getStateRng, persistRngState } from '$lib/game/ai/stateRng';
import { malletHomePosition } from '$lib/game/table/geometry';
import {
    applyMalletImpulse,
    bouncePuckOffWalls,
    checkGoalScore,
    effectiveWalls,
    findWinningMalletHit,
    integratePuck
} from '$lib/game/physics/puckPhysics';
import { applyGoalScoring } from '$lib/game/physics/scoring';

export function beginFaceoff(state: WebHockeyState): void {
    const rng = getStateRng(state);

    state.phase = 'faceoff';
    state.faceoffTicksRemaining = Math.round(
        WEB_HOCKEY_CONSTANTS.FACEOFF_FREEZE_SECONDS * WEB_HOCKEY_CONSTANTS.TICK_RATE_HZ
    );
    state.lastTouchSlot = null;
    state.puck.x = state.table.centerX;
    state.puck.y = state.table.centerY;

    const angle = rng.next() * Math.PI * 2;
    const speed = WEB_HOCKEY_CONSTANTS.FACEOFF_DRIFT_SPEED;
    state.puck.vx = Math.cos(angle) * speed;
    state.puck.vy = Math.sin(angle) * speed;

    for (const m of Object.values(state.mallets)) {
        if (!m.active) continue;
        const home = malletHomePosition(state.table, m.slotIndex, WEB_HOCKEY_CONSTANTS.MALLET_RADIUS);
        m.x = home.x;
        m.y = home.y;
        m.vx = 0;
        m.vy = 0;
    }

    persistRngState(state, rng);
}

export function simulateTick(state: WebHockeyState): void {
    if (state.phase === 'finished') return;

    if (state.phase === 'countdown') {
        state.countdownTicksRemaining--;
        if (state.countdownTicksRemaining <= 0) {
            beginFaceoff(state);
        }
        state.tick++;
        return;
    }

    if (state.phase === 'faceoff') {
        state.faceoffTicksRemaining--;
        if (state.faceoffTicksRemaining <= 0) {
            state.phase = 'playing';
        }
        state.tick++;
        return;
    }

    // playing
    const dt =
        WEB_HOCKEY_CONSTANTS.TICK_MS /
        1000 /
        WEB_HOCKEY_CONSTANTS.PHYSICS_SUBSTEPS;
    const walls = effectiveWalls(state.table);
    const mallets = Object.values(state.mallets);
    const pr = WEB_HOCKEY_CONSTANTS.PUCK_RADIUS;
    const mr = WEB_HOCKEY_CONSTANTS.MALLET_RADIUS;

    for (let step = 0; step < WEB_HOCKEY_CONSTANTS.PHYSICS_SUBSTEPS; step++) {
        const prevX = state.puck.x;
        const prevY = state.puck.y;
        integratePuck(state.puck, dt);
        bouncePuckOffWalls(state.puck, walls, pr);

        const hit = findWinningMalletHit(state.puck, mallets, pr, mr);
        if (hit && hit.closingSpeed >= -20) {
            applyMalletImpulse(state.puck, hit, pr, mr);
            state.lastTouchSlot = hit.slotIndex;
            // Separate from mallet
            const m = state.mallets[hit.slotIndex];
            if (m) {
                const dx = state.puck.x - m.x;
                const dy = state.puck.y - m.y;
                const d = Math.hypot(dx, dy) || 1;
                const need = pr + mr;
                if (d < need) {
                    state.puck.x = m.x + (dx / d) * need;
                    state.puck.y = m.y + (dy / d) * need;
                }
            }
        }

        const scored = checkGoalScore(state.puck, prevX, prevY, state.table.goals, pr);
        if (scored !== null) {
            const ended = applyGoalScoring(state, scored, state.lastTouchSlot);
            if (!ended) {
                beginFaceoff(state);
            }
            break;
        }
    }

    // Decay mallet reported velocity toward 0 when not updated
    for (const m of mallets) {
        m.vx *= 0.85;
        m.vy *= 0.85;
    }

    state.tick++;
}
