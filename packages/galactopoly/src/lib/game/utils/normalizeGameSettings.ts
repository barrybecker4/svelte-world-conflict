import type { GameSettings } from '$lib/game/entities/gameTypes';
import { GALACTOPOLY_CONSTANTS } from '$lib/game/constants/gameConstants';

export function normalizeGameSettings(settings?: Partial<GameSettings>): GameSettings {
    return {
        planetsCostMultiple:
            settings?.planetsCostMultiple ?? GALACTOPOLY_CONSTANTS.DEFAULT_PLANETS_COST_MULTIPLE,
        fixedLotteryPayout: settings?.fixedLotteryPayout ?? GALACTOPOLY_CONSTANTS.DEFAULT_FIXED_LOTTERY_PAYOUT,
        lotteryIncludesFees:
            settings?.lotteryIncludesFees ?? GALACTOPOLY_CONSTANTS.DEFAULT_LOTTERY_INCLUDES_FEES,
        hyperwarpPassingAmount:
            settings?.hyperwarpPassingAmount ?? GALACTOPOLY_CONSTANTS.DEFAULT_HYPERWARP_PASSING_AMOUNT,
        randomPropertyDistribution: settings?.randomPropertyDistribution ?? false,
        randomTurnOrder: settings?.randomTurnOrder ?? true
    };
}
