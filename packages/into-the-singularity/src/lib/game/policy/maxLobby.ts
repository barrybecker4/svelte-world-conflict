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

const LOBBY_SLIDER_TARGET_STEPS = 100;
const LOBBY_SLIDER_MIN_STEP_BITCOIN = 1e-8;
const LOBBY_SLIDER_MIN_STEP_FIAT = 0.01;

/**
 * Range input step for policy lobby slider: ~{@link LOBBY_SLIDER_TARGET_STEPS} stops across [0, maxLobby].
 * Fiat uses a cent floor; Bitcoin uses a satoshi-scale floor so post–BTC-standard amounts stay usable.
 */
export function getLobbySliderStep(maxLobby: number, monetaryStandard: 'fiat' | 'bitcoin'): number {
    if (maxLobby <= 0 || !Number.isFinite(maxLobby)) return 1;
    const raw = maxLobby / LOBBY_SLIDER_TARGET_STEPS;
    if (monetaryStandard === 'bitcoin') {
        return Math.max(raw, LOBBY_SLIDER_MIN_STEP_BITCOIN);
    }
    return Math.max(raw, LOBBY_SLIDER_MIN_STEP_FIAT);
}
