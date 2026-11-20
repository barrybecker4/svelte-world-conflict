import type { WebHockeyState } from '#lib/game/entities/gameTypes.js';
import { processWebHockeyAI } from '#lib/game/ai/WebHockeyAI.js';
import { simulateTick } from '#lib/game/simulation/tick.js';
import { checkMatchEndByElimination } from '#lib/game/match/elimination.js';
import { WEB_HOCKEY_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { moveMallet } from '#lib/game/physics/malletContact.js';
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
            const velocity =
                Number.isFinite(action.vx) && Number.isFinite(action.vy)
                    ? { vx: action.vx, vy: action.vy }
                    : undefined;
            const closing = moveMallet(state, action.slotIndex, action.x, action.y, velocity, true);
            if (closing > WEB_HOCKEY_CONSTANTS.MALLET_SFX_MIN_CLOSING) {
                state.sfxEvents = [
                    {
                        kind: 'mallet',
                        intensity: Math.min(
                            1,
                            closing / WEB_HOCKEY_CONSTANTS.SFX_FULL_IMPACT_SPEED
                        )
                    }
                ];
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
