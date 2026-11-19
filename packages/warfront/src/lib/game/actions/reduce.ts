import { WARFRONT_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { WarfrontState } from '#lib/game/entities/gameTypes.js';
import type { WarfrontAction } from '#lib/game/actions/types.js';
import {
    applyClearQueue,
    applyCommand,
    applyQueueUnit,
    applySetAutoBuild,
    applySetHoldFire,
    applySetRally,
    applyStop
} from '#lib/game/actions/commanderOrders.js';
import { applyDemolish } from '#lib/game/actions/demolish.js';
import { isPlaying, ownedStructure } from '#lib/game/actions/ownership.js';
import { applyPlaceStructure } from '#lib/game/actions/placeStructure.js';
import { processWarfrontAI } from '#lib/game/ai/WarfrontAI.js';
import { setResearchActive } from '#lib/game/research/researchPlant.js';
import { destroyStructure, eliminatePlayer } from '#lib/game/simulation/combat/damage.js';
import { runWithPathfindBudget } from '#lib/game/simulation/units/movement.js';
import { simulateTick } from '#lib/game/simulation/tick.js';

export function reduceWarfront(state: WarfrontState, action: WarfrontAction): WarfrontState {
    switch (action.type) {
        case 'command':
            applyCommand(state, action.slotIndex, action.unitIds, action.order, action.queue);
            break;
        case 'stop':
            applyStop(state, action.slotIndex, action.unitIds);
            break;
        case 'demolish':
            applyDemolish(state, action.slotIndex, action.unitIds, action.structureIds);
            break;
        case 'placeStructure':
            applyPlaceStructure(
                state,
                action.slotIndex,
                action.structureType,
                action.x,
                action.y,
                action.builderIds,
                action.queue
            );
            break;
        case 'cancelStructure': {
            const structure = ownedStructure(state, action.slotIndex, action.structureId);
            if (structure && structure.buildProgress < 1 && structure.type !== 'hq') {
                applyDemolish(state, action.slotIndex, [], [structure.id]);
            }
            break;
        }
        case 'queueUnit':
            applyQueueUnit(state, action.slotIndex, action.structureId, action.unitType);
            break;
        case 'clearQueue':
            applyClearQueue(state, action.slotIndex, action.structureId);
            break;
        case 'setAutoBuild':
            applySetAutoBuild(state, action.slotIndex, action.structureId, action.unitType);
            break;
        case 'setRally':
            applySetRally(state, action.slotIndex, action.structureId, action.x, action.y);
            break;
        case 'setResearchProject':
            setResearchActive(state, action.slotIndex, action.projectId, action.active);
            break;
        case 'setHoldFire':
            applySetHoldFire(state, action.slotIndex, action.structureIds, action.holdFire);
            break;
        case 'setGameSpeed': {
            const humans = state.players.filter(p => !p.isAI).length;
            if (humans !== 1) break;
            const speedCfg = WARFRONT_CONSTANTS.CONFIG.GAME_SPEED;
            state.gameplaySettings.gameSpeed = Math.min(
                speedCfg.max,
                Math.max(speedCfg.min, action.gameSpeed)
            );
            break;
        }
        case 'tickFrame':
            runWithPathfindBudget(() => {
                processWarfrontAI(state);
                simulateTick(state);
            });
            break;
        case 'resign':
            applyResign(state, action.slotIndex);
            break;
        case 'idleTimeout':
            state.phase = 'finished';
            state.endReason = 'idle_timeout';
            state.winnerId = undefined;
            state.winnerTeamId = undefined;
            break;
        default:
            return state;
    }
    state.actionSeq++;
    return state;
}

function applyResign(state: WarfrontState, slotIndex: number): void {
    if (!isPlaying(state)) return;
    const player = state.players.find(p => p.slotIndex === slotIndex);
    if (!player || player.eliminated) return;
    const hq = Object.keys(state.structures)
        .map(id => state.structures[id]!)
        .find(s => s.owner === slotIndex && s.type === 'hq');
    if (hq) {
        destroyStructure(state, hq, slotIndex);
    } else {
        eliminatePlayer(state, slotIndex, slotIndex);
    }
}
