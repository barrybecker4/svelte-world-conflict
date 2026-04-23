/**
 * Tunables for the corporate Bitcoin treasury AI archetype (public-treasury style:
 * long BTC reserve, capital-markets liquidity, sustained operating spend).
 * Strategy preset references these defaults; other presets can set `bitcoinTreasuryCompany`.
 */

/** Minimum R&D % after floors (supports product quality ~70+ with typical industry caps). */
export const TREASURY_MIN_RD_PERCENT = 22;

/** Minimum marketing % floor for treasury archetype (brand sustain; below hard-maximalist industry math). */
export const TREASURY_MIN_MARKETING_PERCENT = 14;

/** Do not apply full aggressive BTC investment rules until adoption reaches this (0–100). */
export const TREASURY_FULL_BTC_INVEST_RULES_MIN_ADOPTION_PCT = 12;

/** Same, but by in-game years elapsed (soft start for global BTC price). */
export const TREASURY_FULL_BTC_INVEST_RULES_MIN_YEARS = 0.75;

/** Default BTC allocation multiplier vs base hard-tier fractions (was 1.7 on Strategy). */
export const TREASURY_DEFAULT_BITCOIN_FRACTION_MULTIPLIER = 1.12;

/** Weekly invest cap multiplier vs non-treasury baseline (was 1.35 on Strategy). */
export const TREASURY_DEFAULT_INVESTMENT_CAP_MULTIPLIER = 1.12;

/** Alt-asset multiplier for treasury companies (keep non-BTC sleeve small). */
export const TREASURY_DEFAULT_ALT_ASSET_FRACTION_MULTIPLIER = 0.12;
