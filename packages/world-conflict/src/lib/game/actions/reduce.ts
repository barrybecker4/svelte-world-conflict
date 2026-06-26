import {
    ArmyMoveCommand,
    BuildCommand,
    CommandProcessor,
    EndTurnCommand
} from '$lib/game/commands';
import type { AttackEvent } from '$lib/game/mechanics/AttackSequenceGenerator';
import type { GameStateData } from '$lib/game/entities/gameTypes';
import { GameState } from '$lib/game/state/GameState';
import type { WorldConflictAction } from './types';

export interface ReduceWorldConflictResult {
    attackSequence?: AttackEvent[];
}

function playerForSlot(gs: GameState, slotIndex: number) {
    const player = gs.players.find(p => p.slotIndex === slotIndex);
    if (!player) {
        throw new Error(`Player not found for slot ${slotIndex}`);
    }
    return player;
}

/**
 * Apply one authoritative action. Mutates `state` in place and increments `actionSeq`.
 * Caller must validate turn ownership before invoking (same as CommandProcessor today).
 */
export function reduceWorldConflict(
    state: GameStateData,
    action: WorldConflictAction,
    options?: { isSimulation?: boolean }
): ReduceWorldConflictResult {
    const gs = GameState.fromJSON(state);
    const player = playerForSlot(gs, action.slotIndex);
    const processor = new CommandProcessor();
    processor.isSimulation = options?.isSimulation ?? false;

    let command: ArmyMoveCommand | BuildCommand | EndTurnCommand;
    switch (action.type) {
        case 'armyMove':
            command = new ArmyMoveCommand(gs, player, action.source, action.destination, action.count);
            break;
        case 'build':
            command = new BuildCommand(gs, player, action.regionIndex, action.upgradeIndex);
            break;
        case 'endTurn':
            command = new EndTurnCommand(gs, player);
            break;
        default: {
            const _exhaustive: never = action;
            throw new Error(`Unknown action type: ${(_exhaustive as WorldConflictAction).type}`);
        }
    }

    const result = processor.process(command);
    if (!result.success || !result.newState) {
        throw new Error(result.error ?? 'Action failed');
    }

    const next = result.newState.toJSON();
    Object.assign(state, next);
    state.actionSeq = (state.actionSeq ?? 0) + 1;

    const attackSequence =
        action.type === 'armyMove' && command instanceof ArmyMoveCommand
            ? command.attackSequence
            : undefined;

    return { attackSequence };
}

/** Build a wire action from reducer output (attach presentation for army moves). */
export function toWireAction(
    action: WorldConflictAction,
    presentation?: ReduceWorldConflictResult
): WorldConflictAction {
    if (action.type !== 'armyMove' || !presentation?.attackSequence?.length) {
        return action;
    }
    return {
        ...action,
        presentation: { attackSequence: presentation.attackSequence }
    };
}
