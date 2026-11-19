import type { GalacticGameStateData } from '#lib/game/entities/gameTypes.js';
import { GalacticGameState } from '#lib/game/state/GalacticGameState.js';
import { processGameState } from '#lib/game/processing/GameLoop.js';
import { applyBuildShips, applyResign, applySendArmada } from './commands';
import type { AdvanceSimulationPresentation, GalacticConflictAction } from './types';
import { stateForPersistence } from './stateForPersistence';

export interface ReduceGalacticConflictResult {
    presentation?: AdvanceSimulationPresentation;
}

function captureEphemeralPresentation(gameState: GalacticGameState): AdvanceSimulationPresentation {
    return {
        battleReplays: gameState.recentBattleReplays.map(replay => ({ ...replay })),
        reinforcementEvents: gameState.recentReinforcementEvents.map(event => ({ ...event })),
        conquestEvents: gameState.recentConquestEvents.map(event => ({ ...event })),
        eliminationEvents: gameState.recentPlayerEliminationEvents.map(event => ({ ...event }))
    };
}

function clearEphemeralEvents(gameState: GalacticGameState): void {
    gameState.clearBattleReplays();
    gameState.clearReinforcementEvents();
    gameState.clearConquestEvents();
    gameState.clearPlayerEliminationEvents();
}

function hasPresentationContent(presentation: AdvanceSimulationPresentation): boolean {
    return (
        (presentation.battleReplays?.length ?? 0) > 0 ||
        (presentation.reinforcementEvents?.length ?? 0) > 0 ||
        (presentation.conquestEvents?.length ?? 0) > 0 ||
        (presentation.eliminationEvents?.length ?? 0) > 0
    );
}

/**
 * Apply one authoritative action. Mutates `state` in place and increments `actionSeq`.
 */
export function reduceGalacticConflict(
    state: GalacticGameStateData,
    action: GalacticConflictAction
): ReduceGalacticConflictResult {
    const gameState = GalacticGameState.fromJSON(state);
    let presentation: AdvanceSimulationPresentation | undefined;

    switch (action.type) {
        case 'sendArmada':
            applySendArmada(gameState, action);
            break;
        case 'buildShips':
            applyBuildShips(gameState, action);
            break;
        case 'resign':
            applyResign(gameState, action);
            break;
        case 'advanceSimulation': {
            processGameState(gameState, action.atTime);
            const captured = captureEphemeralPresentation(gameState);
            if (hasPresentationContent(captured)) {
                presentation = captured;
            }
            clearEphemeralEvents(gameState);
            break;
        }
        default: {
            const _exhaustive: never = action;
            throw new Error(`Unknown action type: ${(_exhaustive as GalacticConflictAction).type}`);
        }
    }

    const next = stateForPersistence(gameState.toJSON());
    Object.assign(state, next);
    state.actionSeq = (state.actionSeq ?? 0) + 1;

    return { presentation };
}

/** Build a wire action from reducer output (attach presentation for simulation steps). */
export function toWireAction(
    action: GalacticConflictAction,
    result?: ReduceGalacticConflictResult
): GalacticConflictAction {
    if (action.type !== 'advanceSimulation' || !result?.presentation) {
        return action;
    }
    return {
        ...action,
        presentation: result.presentation
    };
}
