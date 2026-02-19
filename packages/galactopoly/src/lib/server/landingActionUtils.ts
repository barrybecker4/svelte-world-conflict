/**
 * Landing Action Utilities
 * Shared utilities for processing automatic landing actions (tax, lottery)
 */
import type { GalactopolyGameState } from '$lib/game/state/GalactopolyGameState';
import { TaxManager } from '$lib/game/mechanics/TaxManager';
import { LandingHandler } from '$lib/game/mechanics/LandingHandler';
import { formatCredits } from '$lib/utils/formatUtils';
import { formatPlayerNameForLog } from '$lib/utils/logMessageUtils';
import { createPlayerEvent } from './api-utils';

export interface ProcessedLandingAction {
    playerEvent?: ReturnType<typeof createPlayerEvent>;
}

/**
 * Processes tax landing action
 */
export function processTaxLanding(
    gameState: GalactopolyGameState,
    playerSlot: number,
    landingAction: LandingHandler.LandingAction
): ProcessedLandingAction | null {
    if (landingAction.type !== 'tax' || !landingAction.space) {
        return null;
    }

    const player = gameState.getPlayerBySlot(playerSlot);
    if (!player) {
        return null;
    }

    const spaceType = landingAction.space.type;
    let taxResult: { success: boolean; amount: number; error?: string };
    let taxType: 'wealth-tax' | 'luxury-tax';

    if (spaceType === 'wealth-tax') {
        taxType = 'wealth-tax';
        taxResult = TaxManager.payWealthTax(gameState, playerSlot);
    } else if (spaceType === 'luxury-tax') {
        taxType = 'luxury-tax';
        taxResult = TaxManager.payLuxuryTax(gameState, playerSlot);
    } else {
        return null;
    }

    if (taxResult.success && taxResult.amount > 0) {
        const taxName = taxType === 'wealth-tax' ? 'Wealth Tax' : 'Luxury Tax';
        const playerEvent = createPlayerEvent(
            playerSlot,
            player.name,
            player.token,
            'pay-tax',
            `${formatPlayerNameForLog(player.name, playerSlot)} pays ${formatCredits(taxResult.amount)} credits in ${taxName}`
        );

        return { playerEvent };
    }

    return null;
}

/**
 * Processes lottery landing action
 */
export function processLotteryLanding(
    gameState: GalactopolyGameState,
    playerSlot: number,
    landingAction: LandingHandler.LandingAction
): ProcessedLandingAction | null {
    if (landingAction.type !== 'lottery') {
        return null;
    }

    const player = gameState.getPlayerBySlot(playerSlot);
    if (!player) {
        return null;
    }

    // Calculate lottery payout
    // Use fixedLotteryPayout if set, otherwise use lotteryPool
    const payout =
        gameState.state.settings.fixedLotteryPayout > 0
            ? gameState.state.settings.fixedLotteryPayout
            : gameState.state.lotteryPool;

    if (payout > 0) {
        // Give player the payout
        gameState.addCredits(playerSlot, payout);

        // If using lottery pool, reset it after payout
        if (gameState.state.settings.fixedLotteryPayout === 0) {
            gameState.state.lotteryPool = 0;
        }

        const playerEvent = createPlayerEvent(
            playerSlot,
            player.name,
            player.token,
            'lottery',
            `${formatPlayerNameForLog(player.name, playerSlot)} collects ${formatCredits(payout)} credits from the Lottery`
        );

        return { playerEvent };
    }

    return null;
}

/**
 * Processes automatic landing actions (tax and lottery)
 * Returns player event if one was created
 */
export function processAutomaticLandingActions(
    gameState: GalactopolyGameState,
    playerSlot: number,
    landingAction: LandingHandler.LandingAction | null
): ProcessedLandingAction | null {
    if (!landingAction) {
        return null;
    }

    // Process tax
    if (landingAction.type === 'tax') {
        return processTaxLanding(gameState, playerSlot, landingAction);
    }

    // Process lottery
    if (landingAction.type === 'lottery') {
        return processLotteryLanding(gameState, playerSlot, landingAction);
    }

    return null;
}
