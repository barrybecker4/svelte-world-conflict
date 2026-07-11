/**
 * Helpers for when the current player may roll or must roll again after doubles.
 */
export interface RollTurnFlags {
    hasRolled: boolean;
    doublesCount: number;
    lastDiceRoll?: { isDoubles?: boolean; die1?: number; die2?: number } | null;
}

export function canRollAgainThisTurn(flags: RollTurnFlags): boolean {
    return !!(flags.lastDiceRoll?.isDoubles && flags.doublesCount > 0 && flags.doublesCount < 3);
}

/** True when Roll Dice / Roll again should be offered (not jail). */
export function shouldShowRollDiceButton(flags: RollTurnFlags): boolean {
    return !flags.hasRolled || canRollAgainThisTurn(flags);
}
