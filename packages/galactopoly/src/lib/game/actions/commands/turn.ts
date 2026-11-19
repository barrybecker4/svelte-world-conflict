import type { GalactopolyGameState } from '#lib/game/state/GalactopolyGameState.js';
import { TurnManager } from '#lib/game/mechanics/TurnManager.js';
import { GALACTOPOLY_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { createPlayerEvent, type PlayerEventPayload } from '#lib/game/utils/playerEventFactory.js';
import { formatPlayerNameForLog } from '#lib/utils/logMessageUtils.js';
import type { ApplyGalactopolyResult } from '../types';
import {
    emptyPresentation,
    requireCurrentTurn,
    requireNotEliminated,
    requirePlayer,
    resultWithEvents
} from './helpers';

function autoBankruptEvent(
    slot: number,
    player: NonNullable<ReturnType<GalactopolyGameState['getPlayerBySlot']>>
): PlayerEventPayload {
    return createPlayerEvent(
        slot,
        player.name,
        player.token,
        'bankrupt',
        `${formatPlayerNameForLog(player.name, slot)} went bankrupt due to negative credits timeout and was eliminated.`
    );
}

function collectAutoBankruptEvents(gs: GalactopolyGameState, bankruptedSlots: number[]): PlayerEventPayload[] {
    const events: PlayerEventPayload[] = [];
    for (const slot of bankruptedSlots) {
        const player = gs.getPlayerBySlot(slot);
        if (player) events.push(autoBankruptEvent(slot, player));
    }
    return events;
}

function assertCanEndTurn(gs: GalactopolyGameState, playerSlot: number): void {
    if (TurnManager.canEndTurn(gs, playerSlot)) return;
    if (gs.getPlayerCredits(playerSlot) < 0) {
        throw new Error('Cannot end turn with negative credits. You must recover or go bankrupt.');
    }
    throw new Error('Cannot end turn yet');
}

function finalizeTurnAdvance(gs: GalactopolyGameState, playerSlot: number): void {
    if (gs.getPlayerCredits(playerSlot) >= 0) gs.clearNegativeCreditsTimer(playerSlot);
    TurnManager.advanceTurn(gs);
    TurnManager.checkAndEndGameIfNeeded(gs);
}

export function applyEndTurn(gs: GalactopolyGameState, playerSlot: number): ApplyGalactopolyResult {
    requireCurrentTurn(gs, playerSlot);
    assertCanEndTurn(gs, playerSlot);

    const bankruptedSlots = TurnManager.checkAndAutoBankrupt(gs, GALACTOPOLY_CONSTANTS.NEGATIVE_CREDITS_TIMEOUT_MS);
    const playerEvents = collectAutoBankruptEvents(gs, bankruptedSlots);

    TurnManager.checkAndEndGameIfNeeded(gs);
    if (gs.state.status === 'COMPLETED') return resultWithEvents(playerEvents);
    if (bankruptedSlots.includes(playerSlot)) {
        throw new Error('You were automatically bankrupted due to negative credits timeout');
    }

    finalizeTurnAdvance(gs, playerSlot);
    return resultWithEvents(playerEvents);
}

export function applyBankrupt(gs: GalactopolyGameState, playerSlot: number): ApplyGalactopolyResult {
    requireNotEliminated(gs, playerSlot);
    const player = requirePlayer(gs, playerSlot);

    gs.clearNegativeCreditsTimer(playerSlot);
    TurnManager.eliminatePlayer(gs, playerSlot);
    gs.state.playerCredits[playerSlot] = 0;

    return {
        presentation: {
            playerEvents: [
                createPlayerEvent(
                    playerSlot,
                    player.name,
                    player.token,
                    'bankrupt',
                    `${formatPlayerNameForLog(player.name, playerSlot)} went bankrupt and was eliminated.`
                )
            ]
        }
    };
}

function shouldSkipDisconnect(gs: GalactopolyGameState, playerSlot: number): boolean {
    if (gs.state.status !== 'ACTIVE') return true;
    const player = gs.getPlayerBySlot(playerSlot);
    if (!player || player.isAI) return true;
    return (gs.state.disconnectedPlayerSlots || []).includes(playerSlot);
}

export function applyPlayerReconnected(gs: GalactopolyGameState, playerSlot: number): ApplyGalactopolyResult {
    const player = gs.getPlayerBySlot(playerSlot);
    if (!player || player.isAI) return { presentation: emptyPresentation() };

    const disconnectedSlots = gs.state.disconnectedPlayerSlots || [];
    if (!disconnectedSlots.includes(playerSlot)) return { presentation: emptyPresentation() };

    gs.state.disconnectedPlayerSlots = disconnectedSlots.filter(slot => slot !== playerSlot);
    return { presentation: emptyPresentation() };
}

export function applyPlayerDisconnected(gs: GalactopolyGameState, playerSlot: number): ApplyGalactopolyResult {
    if (shouldSkipDisconnect(gs, playerSlot)) return { presentation: emptyPresentation() };

    const disconnectedSlots = gs.state.disconnectedPlayerSlots || [];
    gs.state.disconnectedPlayerSlots = [...disconnectedSlots, playerSlot];

    if (gs.currentPlayerSlot === playerSlot) TurnManager.advanceTurn(gs);
    TurnManager.checkAndEndGameIfNeeded(gs);

    return { presentation: emptyPresentation() };
}
