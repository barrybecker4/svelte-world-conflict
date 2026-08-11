import type { WebHockeyState } from '$lib/game/entities/gameTypes';
import { processWebHockeyAI } from '$lib/game/ai/WebHockeyAI';
import { simulateTick, beginFaceoff } from '$lib/game/simulation/tick';
import { checkMatchEndByElimination } from '$lib/game/physics/scoring';
import { WEB_HOCKEY_CONSTANTS } from '$lib/game/constants/gameConstants';
import { clampToVoronoiZone } from '$lib/game/table/geometry';
import { sweepMalletMove } from '$lib/game/physics/puckPhysics';
import type { WebHockeyAction } from './types';

function canAcceptMallet(state: WebHockeyState, slotIndex: number): boolean {
    if (state.phase !== 'playing' && state.phase !== 'faceoff' && state.phase !== 'countdown') {
        return false;
    }
    const m = state.mallets[slotIndex];
    return !!m?.active;
}

function applyResign(state: WebHockeyState, slotIndex: number): void {
    if (state.phase === 'finished') return;
    const m = state.mallets[slotIndex];
    if (!m?.active) return;

    m.active = false;
    m.vx = 0;
    m.vy = 0;
    if (!state.eliminated.includes(slotIndex)) {
        state.eliminated.push(slotIndex);
    }
    const goal = state.table.goals.find(g => g.slotIndex === slotIndex);
    if (goal) goal.sealed = true;

    checkMatchEndByElimination(state);
}

/** Deterministic state transition for one authoritative action. Mutates and returns `state`. */
export function reduceWebHockey(state: WebHockeyState, action: WebHockeyAction): WebHockeyState {
    switch (action.type) {
        case 'malletSample': {
            if (!canAcceptMallet(state, action.slotIndex)) break;
            const m = state.mallets[action.slotIndex]!;
            const clamped = clampToVoronoiZone(
                action.x,
                action.y,
                action.slotIndex,
                state.table.goals,
                WEB_HOCKEY_CONSTANTS.MALLET_RADIUS
            );
            const dt = WEB_HOCKEY_CONSTANTS.TICK_MS / 1000;
            m.vx = Number.isFinite(action.vx) ? action.vx : (clamped.x - m.x) / dt;
            m.vy = Number.isFinite(action.vy) ? action.vy : (clamped.y - m.y) / dt;

            if (state.phase !== 'playing') {
                // Countdown / faceoff: track pose only — don't strike the puck yet.
                m.x = clamped.x;
                m.y = clamped.y;
                break;
            }

            const closing = sweepMalletMove(state.puck, m, clamped.x, clamped.y, state.table);
            if (closing > 0) {
                state.lastTouchSlot = action.slotIndex;
                if (closing > 40) {
                    state.sfxEvents = [
                        { kind: 'mallet', intensity: Math.min(1, closing / 520) }
                    ];
                }
            }
            break;
        }
        case 'tickFrame':
            processWebHockeyAI(state);
            simulateTick(state);
            break;
        case 'resign':
            applyResign(state, action.slotIndex);
            break;
        case 'idleTimeout':
            state.phase = 'finished';
            state.endReason = 'idle_timeout';
            state.winnerId = undefined;
            break;
        default:
            return state;
    }
    state.actionSeq++;
    return state;
}

export { beginFaceoff };
