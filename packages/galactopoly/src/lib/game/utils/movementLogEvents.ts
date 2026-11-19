import type { Player } from '#lib/game/entities/gameTypes.js';
import type { GalactopolyGameState } from '#lib/game/state/GalactopolyGameState.js';
import type { LandingAction } from '#lib/game/mechanics/LandingHandler.js';
import { getPropertyByAnyType, getPropertyName } from '#lib/game/mechanics/propertyUtils.js';
import { SPACEPORT_PROPERTIES, UTILITY_PROPERTIES } from '#lib/game/constants/boardLayout.js';
import { formatCredits } from '#lib/utils/formatUtils.js';
import { formatPlayerNameForLog, formatPropertyNameForLog } from '#lib/utils/logMessageUtils.js';
import { createPlayerEvent, type PlayerEventPayload } from './playerEventFactory';
import type { DiceRoll } from './movementReplayUtils';

function extractPropertyIdFromSpace(gs: GalactopolyGameState, space: LandingAction['space']): number | undefined {
    if (!space) return undefined;
    if ('id' in space && typeof space.id === 'number') return space.id;
    if (space.type === 'spaceport') {
        return SPACEPORT_PROPERTIES.find(sp => sp.position === space.position)?.id;
    }
    if (space.type === 'utility') {
        return UTILITY_PROPERTIES.find(u => u.position === space.position)?.id;
    }
    if (space.type === 'property') {
        return gs.state.properties.find(p => p.position === space.position)?.id;
    }
    return undefined;
}

function formatLandingOwnershipSuffix(
    gs: GalactopolyGameState,
    playerSlot: number,
    landingAction: LandingAction
): string {
    if (landingAction.type === 'buy-property') return ' (unowned)';
    if (landingAction.type === 'pay-rent' && landingAction.ownerSlot !== undefined) {
        const owner = gs.getPlayerBySlot(landingAction.ownerSlot);
        const ownerName = owner?.name ?? `Player ${landingAction.ownerSlot + 1}`;
        return ` (owned by ${formatPlayerNameForLog(ownerName, landingAction.ownerSlot)})`;
    }

    const propertyId = landingAction.propertyId ?? extractPropertyIdFromSpace(gs, landingAction.space);
    if (propertyId !== undefined && landingAction.type === 'none') {
        const owner = gs.getPropertyOwner(propertyId);
        if (owner === playerSlot) return ' (own property)';
    }

    return '';
}

export function formatRollDiceMessage(playerName: string, playerSlot: number, roll: DiceRoll): string {
    const doublesSuffix = roll.isDoubles ? ' — doubles!' : '';
    return `${formatPlayerNameForLog(playerName, playerSlot)} rolled ${roll.die1} and ${roll.die2} (${roll.total})${doublesSuffix}`;
}

export function createRollDiceEvent(player: Player, roll: DiceRoll): PlayerEventPayload {
    return createPlayerEvent(
        player.slotIndex,
        player.name,
        player.token,
        'roll-dice',
        formatRollDiceMessage(player.name, player.slotIndex, roll)
    );
}

export function formatHyperwarpPassMessage(playerName: string, playerSlot: number, amount: number): string {
    return `${formatPlayerNameForLog(playerName, playerSlot)} passes Hyperwarp and collects ${formatCredits(amount)} credits`;
}

export function createHyperwarpPassEvent(player: Player, amount: number): PlayerEventPayload {
    return createPlayerEvent(
        player.slotIndex,
        player.name,
        player.token,
        'hyperwarp-pass',
        formatHyperwarpPassMessage(player.name, player.slotIndex, amount)
    );
}

export function formatLandingMessage(
    gs: GalactopolyGameState,
    playerName: string,
    playerSlot: number,
    newPosition: number,
    landingAction: LandingAction
): string | null {
    const suffix = formatLandingOwnershipSuffix(gs, playerSlot, landingAction);

    if (landingAction.propertyId && landingAction.propertyName) {
        return `${formatPlayerNameForLog(playerName, playerSlot)} lands on ${formatPropertyNameForLog(landingAction.propertyName, landingAction.propertyId)}${suffix}`;
    }

    const propertyId = extractPropertyIdFromSpace(gs, landingAction.space);
    if (propertyId !== undefined) {
        const property = getPropertyByAnyType(propertyId);
        if (property) {
            const propertyName = getPropertyName(propertyId);
            return `${formatPlayerNameForLog(playerName, playerSlot)} lands on ${formatPropertyNameForLog(propertyName, propertyId)}${suffix}`;
        }
    }

    const space = landingAction.space ?? gs.getBoardSpaceAtPosition(newPosition);
    if (!space?.name) return null;

    return `${formatPlayerNameForLog(playerName, playerSlot)} lands on ${space.name}${suffix}`;
}

export function createLandingEvent(
    gs: GalactopolyGameState,
    player: Player,
    newPosition: number,
    landingAction: LandingAction | null
): PlayerEventPayload | null {
    if (!landingAction) return null;

    const message = formatLandingMessage(gs, player.name, player.slotIndex, newPosition, landingAction);
    if (!message) return null;

    return createPlayerEvent(player.slotIndex, player.name, player.token, 'land-on', message);
}

export function createCardMoneyEvent(player: Player, amount: number, cardTitle: string): PlayerEventPayload {
    const verb = amount >= 0 ? 'collects' : 'pays';
    return createPlayerEvent(
        player.slotIndex,
        player.name,
        player.token,
        'money',
        `${formatPlayerNameForLog(player.name, player.slotIndex)} ${verb} ${formatCredits(Math.abs(amount))} credits (${cardTitle})`
    );
}

export function collectMovementLogEvents(
    gs: GalactopolyGameState,
    player: Player,
    playerSlot: number,
    roll: DiceRoll,
    movement: {
        newPosition: number;
        passedHyperwarp: boolean;
        landingAction: LandingAction | null;
    }
): PlayerEventPayload[] {
    const events: PlayerEventPayload[] = [createRollDiceEvent(player, roll)];

    if (movement.passedHyperwarp) {
        events.push(createHyperwarpPassEvent(player, gs.state.settings.hyperwarpPassingAmount));
    }

    const landingEvent = createLandingEvent(gs, player, movement.newPosition, movement.landingAction);
    if (landingEvent) events.push(landingEvent);

    return events;
}
