/** @deprecated Use `#lib/game/simulation/sharePriceWarnings.js` directly. */
export {
    isWithinPostBitcoinStandardSharePriceWarningGrace,
    SHARE_PRICE_WARNING_COOLDOWN_MS,
    getLastSharePriceWarningTimestampMs,
    isSharePriceWarningOnCooldown,
    SHARE_PRICE_WARNING_ACTION_SUFFIX,
    isSharePriceInDangerZone,
    shouldEmitSharePriceWarningCrossing,
    getSharePriceWarningDescription,
    wouldCompanyEmitSharePriceWarning,
    appendSummarySharePriceWarning,
    tryEmitStartOfDayWarning,
    tryEmitCrossingWarning
} from '#lib/game/simulation/sharePriceWarnings.js';
