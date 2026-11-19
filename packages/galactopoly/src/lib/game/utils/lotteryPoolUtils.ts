import type { GameSettings } from '#lib/game/entities/gameTypes.js';
import type { GalactopolyGameState } from '#lib/game/state/GalactopolyGameState.js';

export function addToLotteryPool(state: GalactopolyGameState, amount: number): void {
    if (amount > 0 && state.state.settings.lotteryIncludesFees) {
        state.state.lotteryPool += amount;
    }
}

export function getLotteryLandingPayout(settings: GameSettings | undefined, lotteryPool: number): number {
    if (!settings) {
        return lotteryPool;
    }
    if (settings.lotteryIncludesFees) {
        return settings.fixedLotteryPayout + lotteryPool;
    }

    return settings.fixedLotteryPayout > 0 ? settings.fixedLotteryPayout : lotteryPool;
}

export function shouldResetLotteryPoolAfterPayout(settings: GameSettings): boolean {
    return settings.lotteryIncludesFees || settings.fixedLotteryPayout === 0;
}
