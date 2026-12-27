import type { GalactopolyGameState } from '#lib/game/state/GalactopolyGameState.js';
import type { Card } from '#lib/game/entities/gameTypes.js';
import { CardManager } from '#lib/game/mechanics/CardManager.js';
import { type LandingAction, LandingHandler } from '#lib/game/mechanics/LandingHandler.js';
import { calculateSpacesBetween, wouldPassHyperwarp } from '#lib/game/constants/movementOrder.js';
import { createPlayerEvent, type PlayerEventPayload } from '#lib/game/utils/playerEventFactory.js';
import {
    createCardMoneyEvent,
    createHyperwarpPassEvent,
    createLandingEvent
} from '#lib/game/utils/movementLogEvents.js';
import { processAutomaticLandingActions } from '#lib/game/utils/landingProcessing.js';
import { setPendingPurchaseFromLanding } from '#lib/game/utils/pendingPurchase.js';
import { formatPlayerNameForLog } from '#lib/utils/logMessageUtils.js';
import { addReplayToState, createMovementReplay } from '#lib/game/utils/movementReplayUtils.js';
import type { ApplyGalactopolyResult } from '../types';
import { createJailSentEvent, requirePlayer, syncNegativeCreditsTimer } from './helpers';

function isDeferredCardAction(card: Card): boolean {
    return card.action.type === 'move' || card.action.type === 'money' || card.action.type === 'jail';
}

function drawCardEvent(player: ReturnType<typeof requirePlayer>, playerSlot: number, card: Card): PlayerEventPayload {
    return createPlayerEvent(
        playerSlot,
        player.name,
        player.token,
        'draw-card',
        `${formatPlayerNameForLog(player.name, playerSlot)} draws <strong>${card.title}</strong>: ${card.description}`
    );
}

function executeImmediateCardAction(gs: GalactopolyGameState, playerSlot: number, card: Card) {
    const result = CardManager.executeCardAction(gs, playerSlot, card);
    if (!result.success) {
        throw new Error(result.error || 'Failed to execute card action');
    }
    if (card.action.type === 'repairs') {
        syncNegativeCreditsTimer(gs, playerSlot);
    }
    return result;
}

export function applyDrawCard(
    gs: GalactopolyGameState,
    playerSlot: number,
    cardType: 'random-events' | 'social-admin'
): ApplyGalactopolyResult {
    const card = CardManager.drawCard(gs, cardType);
    const result = isDeferredCardAction(card) ? null : executeImmediateCardAction(gs, playerSlot, card);
    const player = requirePlayer(gs, playerSlot);
    return {
        presentation: { playerEvents: [drawCardEvent(player, playerSlot, card)] },
        extra: { card, result }
    };
}

function passedHyperwarpForTargetMove(currentPos: number, newPosition: number): boolean {
    const spaces = calculateSpacesBetween(currentPos, newPosition);
    return spaces > 0 && wouldPassHyperwarp(currentPos, spaces);
}

function computeCardPassedHyperwarp(card: Card, currentPos: number, newPosition: number | undefined): boolean {
    if (card.action.type !== 'move' || newPosition === undefined) return false;
    if (card.action.targetSpace !== undefined || card.action.moveToNearest !== undefined) {
        return passedHyperwarpForTargetMove(currentPos, newPosition);
    }
    if (card.action.value !== undefined && card.action.value > 0) {
        return wouldPassHyperwarp(currentPos, card.action.value);
    }
    return false;
}

function spacesForTargetMove(currentPos: number, newPosition: number): number {
    const spaces = calculateSpacesBetween(currentPos, newPosition);
    if (spaces < 0) throw new Error('Invalid position calculation');
    return spaces;
}

function resolveMoveSpaces(card: Card, currentPos: number, newPosition: number, isDiagonal: boolean): number {
    if (isDiagonal) return 0;
    if (card.action.type !== 'move') throw new Error('Expected move card action');
    if (card.action.targetSpace !== undefined || card.action.moveToNearest !== undefined) {
        return spacesForTargetMove(currentPos, newPosition);
    }
    if (card.action.value !== undefined) {
        return card.action.value;
    }
    return spacesForTargetMove(currentPos, newPosition);
}

function moveCardLanding(
    gs: GalactopolyGameState,
    playerSlot: number,
    newPosition: number
): { landingAction: LandingAction; newPosition: number; isDiagonal: boolean } {
    return {
        landingAction: LandingHandler.handleLanding(gs, playerSlot, newPosition),
        newPosition,
        isDiagonal: false
    };
}

function jailCardLanding(gs: GalactopolyGameState): {
    landingAction: LandingAction;
    newPosition: number;
    isDiagonal: boolean;
} {
    gs.state.hasRolled = true;
    gs.state.doublesCount = 0;
    return {
        landingAction: { type: 'go-to-jail', space: gs.getBoardSpaceAtPosition(0) },
        newPosition: 0,
        isDiagonal: true
    };
}

function resolveCardLanding(
    gs: GalactopolyGameState,
    playerSlot: number,
    card: Card,
    currentPos: number,
    result: ReturnType<typeof CardManager.executeCardAction>
): { landingAction: LandingAction | null; newPosition: number; isDiagonal: boolean } {
    if (card.action.type === 'move' && result.newPosition !== undefined) {
        return moveCardLanding(gs, playerSlot, result.newPosition);
    }
    if (card.action.type === 'jail') return jailCardLanding(gs);
    return { landingAction: null, newPosition: currentPos, isDiagonal: false };
}

function recordCardMovement(
    gs: GalactopolyGameState,
    playerSlot: number,
    card: Card,
    currentPos: number,
    newPosition: number,
    isDiagonal: boolean
) {
    const spaces = resolveMoveSpaces(card, currentPos, newPosition, isDiagonal);
    const replay = createMovementReplay(gs.gameId, playerSlot, currentPos, newPosition, spaces, isDiagonal);
    addReplayToState(gs, [replay]);
    return [replay];
}

function maybeJailCardEvent(card: Card, gs: GalactopolyGameState, playerSlot: number): PlayerEventPayload[] {
    if (card.action.type !== 'jail') return [];
    const player = requirePlayer(gs, playerSlot);
    return [createJailSentEvent(player, playerSlot, ' (Go to Interstellar Prison card)')];
}

export function applyExecuteCardAction(
    gs: GalactopolyGameState,
    playerSlot: number,
    card: Card
): ApplyGalactopolyResult {
    if (!isDeferredCardAction(card)) {
        throw new Error('Card action is not a move, money, or jail action');
    }

    const currentPos = gs.getPlayerPosition(playerSlot);
    const result = CardManager.executeCardAction(gs, playerSlot, card);
    if (!result.success) {
        throw new Error(result.error || 'Failed to execute card action');
    }

    if (card.action.type === 'money') syncNegativeCreditsTimer(gs, playerSlot);

    const passedHyperwarp = computeCardPassedHyperwarp(card, currentPos, result.newPosition);
    const landing = resolveCardLanding(gs, playerSlot, card, currentPos, result);
    const movementReplays =
        card.action.type === 'move' || card.action.type === 'jail'
            ? recordCardMovement(gs, playerSlot, card, currentPos, landing.newPosition, landing.isDiagonal)
            : undefined;
    const player = requirePlayer(gs, playerSlot);
    const playerEvents = maybeJailCardEvent(card, gs, playerSlot);

    if (card.action.type === 'money' && result.credits !== undefined) {
        playerEvents.push(createCardMoneyEvent(player, result.credits, card.title));
    }

    if (card.action.type === 'move' || card.action.type === 'jail') {
        if (passedHyperwarp) {
            playerEvents.push(createHyperwarpPassEvent(player, gs.state.settings.hyperwarpPassingAmount));
        }
        const landingEvent = createLandingEvent(gs, player, landing.newPosition, landing.landingAction);
        if (landingEvent) playerEvents.push(landingEvent);
        const processed = processAutomaticLandingActions(gs, playerSlot, landing.landingAction);
        if (processed?.playerEvent) playerEvents.push(processed.playerEvent);
        setPendingPurchaseFromLanding(gs, playerSlot, landing.landingAction);
    }

    return {
        presentation: {
            movementReplays,
            playerEvents: playerEvents.length > 0 ? playerEvents : undefined,
            landingAction: landing.landingAction,
            passedHyperwarp
        },
        extra: { result }
    };
}
