/**
 * Automatic landing action processing (tax, lottery).
 * Shared by roll, jail-action, and action-sync commands.
 */
import type { GalactopolyGameState } from '#lib/game/state/GalactopolyGameState.js';
import { TaxManager, type WealthTaxBreakdown } from '#lib/game/mechanics/TaxManager.js';
import type { LandingAction } from '#lib/game/mechanics/LandingHandler.js';
import { formatCredits } from '#lib/utils/formatUtils.js';
import { formatPlayerNameForLog } from '#lib/utils/logMessageUtils.js';
import { createPlayerEvent, type PlayerEventPayload } from '#lib/game/utils/playerEventFactory.js';
import { getLotteryLandingPayout, shouldResetLotteryPoolAfterPayout } from '#lib/game/utils/lotteryPoolUtils.js';

export { getLotteryLandingPayout } from '#lib/game/utils/lotteryPoolUtils.js';

export interface ProcessedLandingAction {
    playerEvent?: PlayerEventPayload;
}

export function processTaxLanding(
    gameState: GalactopolyGameState,
    playerSlot: number,
    landingAction: LandingAction
): ProcessedLandingAction | null {
    if (landingAction.type !== 'tax' || !landingAction.space) {
        return null;
    }

    const player = gameState.getPlayerBySlot(playerSlot);
    if (!player) {
        return null;
    }

    const spaceType = landingAction.space.type;
    let taxResult: {
        success: boolean;
        amount: number;
        breakdown?: WealthTaxBreakdown;
        error?: string;
    };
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
        const explanation =
            taxType === 'wealth-tax' && taxResult.breakdown
                ? ` ${TaxManager.formatWealthTaxExplanation(taxResult.breakdown)}`
                : '';
        const playerEvent = createPlayerEvent(
            playerSlot,
            player.name,
            player.token,
            'pay-tax',
            `${formatPlayerNameForLog(player.name, playerSlot)} pays ${formatCredits(taxResult.amount)} credits in ${taxName}${explanation}`
        );

        return { playerEvent };
    }

    return null;
}

export function processLotteryLanding(
    gameState: GalactopolyGameState,
    playerSlot: number,
    landingAction: LandingAction
): ProcessedLandingAction | null {
    if (landingAction.type !== 'lottery') {
        return null;
    }

    const player = gameState.getPlayerBySlot(playerSlot);
    if (!player) {
        return null;
    }

    const payout = getLotteryLandingPayout(gameState.state.settings, gameState.state.lotteryPool);

    if (payout > 0) {
        gameState.addCredits(playerSlot, payout);

        if (shouldResetLotteryPoolAfterPayout(gameState.state.settings)) {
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

export function processAutomaticLandingActions(
    gameState: GalactopolyGameState,
    playerSlot: number,
    landingAction: LandingAction | null
): ProcessedLandingAction | null {
    if (!landingAction) {
        return null;
    }

    if (landingAction.type === 'tax') {
        return processTaxLanding(gameState, playerSlot, landingAction);
    }

    if (landingAction.type === 'lottery') {
        return processLotteryLanding(gameState, playerSlot, landingAction);
    }

    return null;
}
