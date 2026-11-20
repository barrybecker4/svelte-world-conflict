import type { SpaceWarState } from '#lib/game/entities/gameTypes.js';
import { processSpaceWarAI } from '#lib/game/ai/SpaceWarAI.js';
import { checkWinCondition } from '#lib/game/simulation/winCondition.js';
import { simulateTick } from '#lib/game/simulation/tick.js';
import type { SpaceWarAction } from './types';

function canAcceptPlayerAction(state: SpaceWarState, slotIndex: number): boolean {
    if (state.phase !== 'playing') return false;
    const ship = state.ships[slotIndex];
    return !!ship?.alive && ship.respawnTicksRemaining <= 0 && ship.hyperspacePhase === null;
}

function applyResign(state: SpaceWarState, slotIndex: number): void {
    if (state.phase !== 'playing') return;
    const ship = state.ships[slotIndex];
    if (!ship?.alive) return;
    ship.alive = false;
    ship.shieldEnergy = 0;
    checkWinCondition(state);
}

export function reduceSpaceWar(state: SpaceWarState, action: SpaceWarAction): SpaceWarState {
    switch (action.type) {
        case 'rotate': {
            if (!canAcceptPlayerAction(state, action.slotIndex)) break;
            state.ships[action.slotIndex]!.control.rotate = action.direction;
            break;
        }
        case 'thrust': {
            if (!canAcceptPlayerAction(state, action.slotIndex)) break;
            state.ships[action.slotIndex]!.control.thrust = action.active;
            break;
        }
        case 'cloak': {
            if (!canAcceptPlayerAction(state, action.slotIndex)) break;
            state.ships[action.slotIndex]!.control.cloak = action.active;
            break;
        }
        case 'shiftEnergy': {
            if (!canAcceptPlayerAction(state, action.slotIndex)) break;
            state.ships[action.slotIndex]!.control.shiftEnergy = action.direction;
            break;
        }
        case 'firePhaser': {
            if (!canAcceptPlayerAction(state, action.slotIndex)) break;
            state.ships[action.slotIndex]!.firePhaserPending = true;
            break;
        }
        case 'firePhoton': {
            if (!canAcceptPlayerAction(state, action.slotIndex)) break;
            state.ships[action.slotIndex]!.firePhotonPending = true;
            break;
        }
        case 'hyperspace': {
            if (!canAcceptPlayerAction(state, action.slotIndex)) break;
            state.ships[action.slotIndex]!.hyperspacePending = true;
            break;
        }
        case 'tickFrame':
            processSpaceWarAI(state);
            simulateTick(state, action.nowMs);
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
