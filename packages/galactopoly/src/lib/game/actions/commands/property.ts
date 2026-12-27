import type { GalactopolyGameState } from '#lib/game/state/GalactopolyGameState.js';
import { PropertyManager } from '#lib/game/mechanics/PropertyManager.js';
import { RentCalculator } from '#lib/game/mechanics/RentCalculator.js';
import { BuildingManager } from '#lib/game/mechanics/BuildingManager.js';
import { AuctionManager } from '#lib/game/mechanics/AuctionManager.js';
import { getPropertyByAnyType, getPropertyName } from '#lib/game/mechanics/propertyUtils.js';
import { createPlayerEvent, type PlayerEventPayload } from '#lib/game/utils/playerEventFactory.js';
import { formatPlayerNameForLog, formatPropertyNameForLog } from '#lib/utils/logMessageUtils.js';
import { formatCredits } from '#lib/utils/formatUtils.js';
import { addToLotteryPool } from '#lib/game/utils/lotteryPoolUtils.js';
import type { ApplyGalactopolyResult } from '../types';
import { clearPendingPurchase } from '#lib/game/utils/pendingPurchase.js';
import {
    calculateAdjustedPrice,
    clearNegativeCreditsIfNonNegative,
    createPurchaseEvents,
    emptyPresentation,
    pushAiAuctionEvents,
    requireCurrentTurn,
    requirePlayer,
    syncNegativeCreditsTimer
} from './helpers';

export function applyBuyProperty(
    gs: GalactopolyGameState,
    playerSlot: number,
    propertyId: number
): ApplyGalactopolyResult {
    requireCurrentTurn(gs, playerSlot);
    const result = PropertyManager.buyProperty(gs, playerSlot, propertyId);
    if (!result.success) throw new Error(result.error || 'Failed to buy property');
    clearPendingPurchase(gs);

    const player = requirePlayer(gs, playerSlot);
    const setCompletion = PropertyManager.checkSetCompletion(gs, playerSlot, propertyId);
    const playerEvents = createPurchaseEvents(
        player,
        playerSlot,
        getPropertyName(propertyId),
        calculateAdjustedPrice(gs, propertyId),
        setCompletion,
        propertyId
    );

    return { presentation: { playerEvents }, extra: { setCompleted: setCompletion.completed } };
}

function declineEvent(
    player: ReturnType<typeof requirePlayer>,
    playerSlot: number,
    propertyId: number,
    propertyName: string
): PlayerEventPayload {
    return createPlayerEvent(
        playerSlot,
        player.name,
        player.token,
        'decline-property',
        `${formatPlayerNameForLog(player.name, playerSlot)} declines to buy ${formatPropertyNameForLog(propertyName, propertyId)}`
    );
}

function auctionStartEvent(
    player: ReturnType<typeof requirePlayer>,
    playerSlot: number,
    propertyId: number,
    propertyName: string
): PlayerEventPayload {
    return createPlayerEvent(
        playerSlot,
        player.name,
        player.token,
        'auction-start',
        `Auction started for ${formatPropertyNameForLog(propertyName, propertyId)}! Starting bid: 1 credit`
    );
}

export function applyDeclineProperty(
    gs: GalactopolyGameState,
    playerSlot: number,
    propertyId: number
): ApplyGalactopolyResult {
    requireCurrentTurn(gs, playerSlot);
    const player = requirePlayer(gs, playerSlot);
    const propertyName = getPropertyName(propertyId);
    const playerEvents = [declineEvent(player, playerSlot, propertyId, propertyName)];

    const auctionResult = AuctionManager.startAuction(gs, propertyId, playerSlot);
    if (!auctionResult.success || !auctionResult.auction) {
        throw new Error(auctionResult.error || 'Failed to start auction');
    }
    clearPendingPurchase(gs);

    playerEvents.push(auctionStartEvent(player, playerSlot, propertyId, propertyName));
    pushAiAuctionEvents(gs, playerEvents);

    return { presentation: { playerEvents }, extra: { auction: gs.state.activeAuction } };
}

function requirePropertyOwner(gs: GalactopolyGameState, playerSlot: number, propertyId: number): number {
    if (!getPropertyByAnyType(propertyId)) throw new Error('Invalid property ID');
    const owner = gs.getPropertyOwner(propertyId);
    if (owner === undefined) {
        throw new Error('Property is not owned. It may have been sold or the game state may be out of sync.');
    }
    if (owner === playerSlot) throw new Error('Cannot pay rent to yourself');
    return owner;
}

function payRentEvent(
    payer: ReturnType<typeof requirePlayer>,
    ownerPlayer: ReturnType<typeof requirePlayer>,
    playerSlot: number,
    owner: number,
    propertyId: number,
    rent: number
): PlayerEventPayload {
    return createPlayerEvent(
        playerSlot,
        payer.name,
        payer.token,
        'pay-rent',
        `${formatPlayerNameForLog(payer.name, playerSlot)} pays ${formatPlayerNameForLog(ownerPlayer.name, owner)} ` +
            `${formatCredits(rent)} credits in rent for ${formatPropertyNameForLog(getPropertyName(propertyId), propertyId)}`
    );
}

export function applyPayRent(
    gs: GalactopolyGameState,
    playerSlot: number,
    propertyId: number,
    diceRoll?: number
): ApplyGalactopolyResult {
    requireCurrentTurn(gs, playerSlot);
    const owner = requirePropertyOwner(gs, playerSlot, propertyId);
    const rent = RentCalculator.calculateRent(gs, propertyId, owner, diceRoll);

    gs.forceSubtractCredits(playerSlot, rent);
    if (gs.state.settings.lotteryIncludesFees) {
        addToLotteryPool(gs, rent);
    } else {
        gs.addCredits(owner, rent);
    }
    syncNegativeCreditsTimer(gs, playerSlot);

    const payer = requirePlayer(gs, playerSlot);
    const ownerPlayer = requirePlayer(gs, owner);
    return {
        presentation: { playerEvents: [payRentEvent(payer, ownerPlayer, playerSlot, owner, propertyId, rent)] },
        extra: { rent }
    };
}

function runBuildAction(
    gs: GalactopolyGameState,
    playerSlot: number,
    propertyId: number,
    buildAction: 'buildColony' | 'buildCity' | 'sellBuilding'
) {
    if (buildAction === 'buildColony') return BuildingManager.buildColony(gs, playerSlot, propertyId);
    if (buildAction === 'buildCity') return BuildingManager.buildCity(gs, playerSlot, propertyId);
    if (buildAction === 'sellBuilding') return BuildingManager.sellBuilding(gs, playerSlot, propertyId);
    throw new Error('Invalid action');
}

function buildExtra(result: { cost?: number; amount?: number }) {
    return { cost: result.cost, amount: result.amount ?? result.cost };
}

export function applyBuild(
    gs: GalactopolyGameState,
    playerSlot: number,
    propertyId: number,
    buildAction: 'buildColony' | 'buildCity' | 'sellBuilding'
): ApplyGalactopolyResult {
    const result = runBuildAction(gs, playerSlot, propertyId, buildAction);
    if (!result.success) throw new Error(result.error || 'Build action failed');
    return { presentation: emptyPresentation(), extra: buildExtra(result as { cost?: number; amount?: number }) };
}

function runMortgageAction(
    gs: GalactopolyGameState,
    playerSlot: number,
    propertyId: number,
    mortgageAction: 'mortgage' | 'unmortgage'
) {
    return mortgageAction === 'mortgage'
        ? PropertyManager.mortgageProperty(gs, playerSlot, propertyId)
        : PropertyManager.unmortgageProperty(gs, playerSlot, propertyId);
}

export function applyMortgage(
    gs: GalactopolyGameState,
    playerSlot: number,
    propertyId: number,
    mortgageAction: 'mortgage' | 'unmortgage'
): ApplyGalactopolyResult {
    const result = runMortgageAction(gs, playerSlot, propertyId, mortgageAction);
    if (!result.success) throw new Error(result.error || 'Mortgage action failed');
    clearNegativeCreditsIfNonNegative(gs, playerSlot);
    return {
        presentation: emptyPresentation(),
        extra: { amount: 'amount' in result ? result.amount : 'cost' in result ? result.cost : undefined }
    };
}

export function applySellProperty(
    gs: GalactopolyGameState,
    playerSlot: number,
    propertyId: number
): ApplyGalactopolyResult {
    requireCurrentTurn(gs, playerSlot);
    const result = PropertyManager.sellPropertyToBank(gs, playerSlot, propertyId);
    if (!result.success) throw new Error(result.error || 'Failed to sell property');
    clearNegativeCreditsIfNonNegative(gs, playerSlot);
    return { presentation: emptyPresentation(), extra: { amount: result.amount } };
}
