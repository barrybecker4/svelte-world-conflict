import type { GalactopolyGameStateData } from '#lib/game/entities/gameTypes.js';
import { GalactopolyGameState } from '#lib/game/state/GalactopolyGameState.js';
import { applyGalactopolyAction } from './commands/index';
import type {
    ApplyGalactopolyResult,
    GalactopolyAction,
    GalactopolyActionPresentation,
    GalactopolyWireAction
} from './types';
import { stateForPersistence } from './stateForPersistence';
import { appendPlayerEventHistory } from '#lib/game/utils/playerEventHistory.js';

import type { DiceRoll } from '#lib/game/mechanics/DiceRoller.js';

export interface ReduceGalactopolyOptions {
    wirePresentation?: GalactopolyActionPresentation;
}

function authoritativeRollFromPresentation(
    presentation?: GalactopolyActionPresentation
): DiceRoll | undefined {
    if (presentation?.rollResult) {
        return {
            die1: presentation.rollResult.die1,
            die2: presentation.rollResult.die2,
            total: presentation.rollResult.total,
            isDoubles: presentation.rollResult.isDoubles
        };
    }

    const replayRoll = presentation?.movementReplays?.find(replay => replay.diceRoll)?.diceRoll;
    if (!replayRoll) return undefined;

    return {
        die1: replayRoll.die1,
        die2: replayRoll.die2,
        total: replayRoll.total,
        isDoubles: replayRoll.die1 === replayRoll.die2
    };
}

export interface ReduceGalactopolyResult {
    presentation?: GalactopolyActionPresentation;
    extra?: ApplyGalactopolyResult['extra'];
}

function captureMovementReplays(gs: GalactopolyGameState): GalactopolyActionPresentation['movementReplays'] {
    const replays = gs.state.recentMovementReplays ?? [];
    return replays.length > 0 ? replays.map(replay => ({ ...replay })) : undefined;
}

function clearEphemeralReplays(gs: GalactopolyGameState): void {
    gs.state.recentMovementReplays = [];
}

function mergePresentation(
    fromApply: GalactopolyActionPresentation,
    movementReplays?: GalactopolyActionPresentation['movementReplays']
): GalactopolyActionPresentation | undefined {
    const merged: GalactopolyActionPresentation = {
        ...fromApply,
        movementReplays: fromApply.movementReplays ?? movementReplays
    };

    const hasContent =
        (merged.movementReplays?.length ?? 0) > 0 ||
        (merged.playerEvents?.length ?? 0) > 0 ||
        merged.tradeOffer !== undefined ||
        merged.landingAction !== undefined ||
        merged.rollResult !== undefined ||
        merged.passedHyperwarp !== undefined;

    return hasContent ? merged : undefined;
}

/**
 * Apply one authoritative action. Mutates `state` in place and increments `actionSeq`.
 */
export function reduceGalactopoly(
    state: GalactopolyGameStateData,
    action: GalactopolyAction,
    options?: ReduceGalactopolyOptions
): ReduceGalactopolyResult {
    const gs = GalactopolyGameState.fromJSON(state);
    const authoritativeRoll =
        action.type === 'roll' || action.type === 'jailAction'
            ? authoritativeRollFromPresentation(options?.wirePresentation)
            : undefined;
    const result = applyGalactopolyAction(gs, action, {
        authoritativeRoll,
        wirePresentation: options?.wirePresentation
    });

    const capturedReplays = captureMovementReplays(gs);
    const presentation = mergePresentation(result.presentation, capturedReplays);
    clearEphemeralReplays(gs);
    appendPlayerEventHistory(gs.state, presentation?.playerEvents);

    const next = stateForPersistence(gs.toJSON());
    Object.assign(state, next);
    state.actionSeq = (state.actionSeq ?? 0) + 1;

    return {
        presentation,
        extra: result.extra
    };
}

/** Build a wire action from reducer output (attach presentation for animation/event metadata). */
export function toWireAction(action: GalactopolyAction, result?: ReduceGalactopolyResult): GalactopolyWireAction {
    const tradeOffer = result?.presentation?.tradeOffer ?? result?.extra?.tradeOffer;
    const presentation: GalactopolyActionPresentation | undefined = result?.presentation
        ? {
              ...result.presentation,
              tradeOffer
          }
        : tradeOffer
          ? { tradeOffer }
          : undefined;

    // Embed authoritative trade ids on the action itself so clients reduce deterministically
    // even when presentation is stripped or ignored (issue #558).
    let actionWithIds: GalactopolyAction = action;
    if (action.type === 'tradeOffer' && tradeOffer?.id) {
        actionWithIds = { ...action, tradeId: tradeOffer.id };
    } else if (action.type === 'tradeNegotiate' && tradeOffer?.id) {
        actionWithIds = { ...action, newTradeId: tradeOffer.id };
    }

    if (!presentation) {
        return actionWithIds;
    }

    const hasContent =
        (presentation.movementReplays?.length ?? 0) > 0 ||
        (presentation.playerEvents?.length ?? 0) > 0 ||
        presentation.tradeOffer !== undefined ||
        presentation.landingAction !== undefined ||
        presentation.rollResult !== undefined ||
        presentation.passedHyperwarp !== undefined;

    if (!hasContent) {
        return actionWithIds;
    }

    return {
        ...actionWithIds,
        presentation
    };
}
