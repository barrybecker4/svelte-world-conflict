/**
 * Policy vote lobbying limit: up to 10% of player cash, rounded to 1 significant digit.
 * Shared by UI (PolicyQuestionModal) and server (actionHandlers) for consistent validation.
 */

export function roundTo1SignificantDigit(value: number): number {
    if (value <= 0 || !Number.isFinite(value)) return 0;
    const magnitude = Math.pow(10, Math.floor(Math.log10(value)));
    return Math.round(value / magnitude) * magnitude;
}

/**
 * Maximum lobby dollars allowed for a policy vote: 10% of cash, rounded to 1 significant digit.
 */
export function getMaxLobbyDollars(cash: number): number {
    if (cash <= 0 || !Number.isFinite(cash)) return 0;
    return roundTo1SignificantDigit(cash * 0.1);
}
