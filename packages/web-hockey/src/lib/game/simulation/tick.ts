import { WEB_HOCKEY_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { WebHockeyState } from '$lib/game/entities/gameTypes';
import { getStateRng, persistRngState } from '$lib/game/ai/stateRng';
import { malletHomePosition } from '$lib/game/table/geometry';
import {
    applyMalletImpulse,
    bouncePuckOffPostsAndVertices,
    bouncePuckOffWalls,
    checkGoalScore,
    containPuckOrScore,
    effectiveWalls,
    findWinningMalletHit,
    integratePuck,
    pointInPolygon
} from '$lib/game/physics/puckPhysics';
import { applyGoalScoring } from '$lib/game/physics/scoring';

/** Speed (px/s) that maps to full SFX volume. */
const SFX_FULL_IMPACT_SPEED = 520;
const WALL_SFX_MIN = 35;
const MALLET_SFX_MIN_CLOSING = 40;

function intensityFromSpeed(speed: number): number {
    return Math.max(0.08, Math.min(1, speed / SFX_FULL_IMPACT_SPEED));
}

function handleScore(state: WebHockeyState, goalSlot: number): boolean {
    const ended = applyGoalScoring(state, goalSlot, state.lastTouchSlot);
    state.sfxEvents.push({ kind: 'goal', slotIndex: goalSlot });
    if (!ended) {
        beginFaceoff(state);
    }
    return ended;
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

    let maxWallImpact = 0;
    let maxMalletImpact = 0;

    for (let step = 0; step < WEB_HOCKEY_CONSTANTS.PHYSICS_SUBSTEPS; step++) {
        const prevX = state.puck.x;
        const prevY = state.puck.y;
        integratePuck(state.puck, dt);
        maxWallImpact = Math.max(maxWallImpact, bouncePuckOffWalls(state.puck, walls, pr));
        maxWallImpact = Math.max(
            maxWallImpact,
            bouncePuckOffPostsAndVertices(state.puck, state.table, pr)
        );

        const hit = findWinningMalletHit(state.puck, mallets, pr, mr);
        if (hit && hit.closingSpeed >= -20) {
            if (hit.closingSpeed > MALLET_SFX_MIN_CLOSING) {
                maxMalletImpact = Math.max(maxMalletImpact, hit.closingSpeed);
            }
            applyMalletImpulse(state.puck, hit, pr, mr);
            state.lastTouchSlot = hit.slotIndex;
            const m = state.mallets[hit.slotIndex];
            if (m) {
                const dx = state.puck.x - m.x;
                const dy = state.puck.y - m.y;
                const d = Math.hypot(dx, dy) || 1;
                const need = pr + mr;
                if (d < need) {
                    let sepX = dx / d;
                    let sepY = dy / d;
                    // Don't separate the puck further into a wall / outside the table —
                    // that wedges corner pins. Prefer the inward (toward center) direction.
                    const trialX = m.x + sepX * need;
                    const trialY = m.y + sepY * need;
                    const inside = pointInPolygon(trialX, trialY, state.table.vertices);
                    if (!inside) {
                        const toCx = state.table.centerX - state.puck.x;
                        const toCy = state.table.centerY - state.puck.y;
                        const clen = Math.hypot(toCx, toCy) || 1;
                        sepX = toCx / clen;
                        sepY = toCy / clen;
                    }
                    state.puck.x = m.x + sepX * need;
                    state.puck.y = m.y + sepY * need;
                }
            }
        }

        let scored = checkGoalScore(state.puck, prevX, prevY, state.table.goals, pr);
        if (scored === null) {
            const contained = containPuckOrScore(state.puck, state.table, pr);
            maxWallImpact = Math.max(maxWallImpact, contained.wallImpact);
            scored = contained.scored;
        }

        if (scored !== null) {
            handleScore(state, scored);
            break;
        }
    }

    if (maxWallImpact >= WALL_SFX_MIN) {
        state.sfxEvents.push({ kind: 'wall', intensity: intensityFromSpeed(maxWallImpact) });
    }
    if (maxMalletImpact >= MALLET_SFX_MIN_CLOSING) {
        state.sfxEvents.push({ kind: 'mallet', intensity: intensityFromSpeed(maxMalletImpact) });
    }

    for (const m of mallets) {
        m.vx *= 0.85;
        m.vy *= 0.85;
    }

    state.tick++;
}
