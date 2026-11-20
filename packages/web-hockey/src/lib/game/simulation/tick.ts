import { WEB_HOCKEY_CONSTANTS, frictionValue } from '#lib/game/constants/gameConstants.js';
import type { WebHockeyState } from '#lib/game/entities/gameTypes.js';
import {
    bouncePuckOffPostsAndVertices,
    bouncePuckOffWalls,
    containPuck,
    effectiveWalls,
    integratePuck
} from '#lib/game/physics/puckPhysics.js';
import type { MalletState } from '#lib/game/entities/gameTypes.js';
import { findWinningMalletHit, resolveMalletPuckContact } from '#lib/game/physics/malletContact.js';
import { detectGoalScore } from '#lib/game/physics/goalCrossing.js';
import { applyGoalScoring } from '#lib/game/match/goalScoring.js';
import { beginFaceoff } from '#lib/game/simulation/faceoff.js';
import { applyDeadPuckRule } from '#lib/game/simulation/deadPuck.js';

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

function resolveSubstepMalletContact(
    state: WebHockeyState,
    mallets: MalletState[],
    pr: number,
    mr: number
): number {
    const hit = findWinningMalletHit(state.puck, mallets, pr, mr);
    if (!hit || hit.closingSpeed < WEB_HOCKEY_CONSTANTS.MALLET_CONTACT_CLOSING_TOLERANCE) {
        return 0;
    }
    const m = state.mallets[hit.slotIndex];
    if (!m) {
        throw new Error(`mallet missing for winning hit slot ${hit.slotIndex}`);
    }
    resolveMalletPuckContact(state.puck, m, state.table, pr, mr);
    state.lastTouchSlot = hit.slotIndex;
    return hit.closingSpeed > WEB_HOCKEY_CONSTANTS.MALLET_SFX_MIN_CLOSING
        ? hit.closingSpeed
        : 0;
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
        WEB_HOCKEY_CONSTANTS.TICK_MS / 1000 / WEB_HOCKEY_CONSTANTS.PHYSICS_SUBSTEPS;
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

        maxMalletImpact = Math.max(
            maxMalletImpact,
            resolveSubstepMalletContact(state, mallets, pr, mr)
        );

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

    if (state.phase === 'playing') {
        applyDeadPuckRule(state);
    }

    for (const m of mallets) {
        m.vx *= 0.85;
        m.vy *= 0.85;
    }

    state.tick++;
}
