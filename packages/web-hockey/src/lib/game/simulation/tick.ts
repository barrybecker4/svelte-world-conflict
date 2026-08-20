import { WEB_HOCKEY_CONSTANTS, frictionValue } from '$lib/game/constants/gameConstants';
import type { WebHockeyState } from '$lib/game/entities/gameTypes';
import { getStateRng, persistRngState } from '$lib/game/ai/stateRng';
import { malletHomePosition } from '$lib/game/table/geometry';
import {
    bouncePuckOffPostsAndVertices,
    bouncePuckOffWalls,
    containPuck,
    effectiveWalls,
    integratePuck
} from '$lib/game/physics/puckPhysics';
import {
    applyMalletImpulse,
    findWinningMalletHit,
    resolveMalletPuckContact
} from '$lib/game/physics/malletContact';
import { detectGoalScore } from '$lib/game/physics/goalCrossing';
import { applyGoalScoring } from '$lib/game/physics/scoring';

function intensityFromSpeed(speed: number): number {
    return Math.max(0.08, Math.min(1, speed / WEB_HOCKEY_CONSTANTS.SFX_FULL_IMPACT_SPEED));
}

/** Apply Goal scoring; Face-off + Goal SFX only when attributed. Returns matchEnded. */
function handleScore(state: WebHockeyState, goalSlot: number): boolean {
    const result = applyGoalScoring(state, goalSlot, state.lastTouchSlot);
    if (result.kind === 'ignored') return false;
    state.sfxEvents.push({ kind: 'goal', slotIndex: goalSlot });
    if (!result.matchEnded) {
        beginFaceoff(state);
    }
    return result.matchEnded;
}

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
        m.aimX = undefined;
        m.aimY = undefined;
    }

    persistRngState(state, rng);
}

export function simulateTick(state: WebHockeyState): void {
    state.sfxEvents = [];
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

    const dt =
        WEB_HOCKEY_CONSTANTS.TICK_MS /
        1000 /
        WEB_HOCKEY_CONSTANTS.PHYSICS_SUBSTEPS;
    const walls = effectiveWalls(state.table);
    const mallets = Object.values(state.mallets);
    const pr = WEB_HOCKEY_CONSTANTS.PUCK_RADIUS;
    const mr = WEB_HOCKEY_CONSTANTS.MALLET_RADIUS;
    const puckFriction = frictionValue(state.gameplaySettings.puckFriction);

    let maxWallImpact = 0;
    let maxMalletImpact = 0;

    for (let step = 0; step < WEB_HOCKEY_CONSTANTS.PHYSICS_SUBSTEPS; step++) {
        const prevX = state.puck.x;
        const prevY = state.puck.y;
        integratePuck(state.puck, dt, puckFriction);
        maxWallImpact = Math.max(maxWallImpact, bouncePuckOffWalls(state.puck, walls, pr));
        maxWallImpact = Math.max(
            maxWallImpact,
            bouncePuckOffPostsAndVertices(state.puck, state.table, pr)
        );

        const hit = findWinningMalletHit(state.puck, mallets, pr, mr);
        if (hit && hit.closingSpeed >= WEB_HOCKEY_CONSTANTS.MALLET_CONTACT_CLOSING_TOLERANCE) {
            if (hit.closingSpeed > WEB_HOCKEY_CONSTANTS.MALLET_SFX_MIN_CLOSING) {
                maxMalletImpact = Math.max(maxMalletImpact, hit.closingSpeed);
            }
            const m = state.mallets[hit.slotIndex];
            if (m) {
                resolveMalletPuckContact(state.puck, m, state.table, pr, mr);
                state.lastTouchSlot = hit.slotIndex;
            } else {
                applyMalletImpulse(state.puck, hit);
                state.lastTouchSlot = hit.slotIndex;
            }
        }

        const goalSlot = detectGoalScore(state.puck, prevX, prevY, state.table.goals, pr);
        if (goalSlot !== null) {
            const matchEnded = handleScore(state, goalSlot);
            if (matchEnded || state.phase !== 'playing') break;
            // Ignored attribution: keep Puck in play via containment.
            maxWallImpact = Math.max(maxWallImpact, containPuck(state.puck, state.table, pr));
            continue;
        }

        maxWallImpact = Math.max(maxWallImpact, containPuck(state.puck, state.table, pr));
    }

    if (maxWallImpact >= WEB_HOCKEY_CONSTANTS.WALL_SFX_MIN) {
        state.sfxEvents.push({ kind: 'wall', intensity: intensityFromSpeed(maxWallImpact) });
    }
    if (maxMalletImpact >= WEB_HOCKEY_CONSTANTS.MALLET_SFX_MIN_CLOSING) {
        state.sfxEvents.push({ kind: 'mallet', intensity: intensityFromSpeed(maxMalletImpact) });
    }

    for (const m of mallets) {
        m.vx *= 0.85;
        m.vy *= 0.85;
    }

    state.tick++;
}
