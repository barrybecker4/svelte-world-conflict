// Bitcoin return and scarcity constants (extracted from assetReturns)

/** Bitcoin halving years - block rewards halve ~every 4 years. Effect diminishes over time. */
export const HALVING_YEARS = [2024, 2028, 2032, 2036, 2040, 2044, 2048, 2052, 2056];

/** 20% annual return boost in first cycle post-halving */
export const BASE_HALVING_BOOST = 0.2;

/** Years after a halving beyond which the cycle boost is zero. */
export const HALVING_BOOST_YEARS_CAP = 4;

/** Years-since-halving threshold: below = "early" phase (ramp up), above = "late" phase (decay). */
export const HALVING_CYCLE_PHASE_THRESHOLD_YEARS = 1.5;

/** Early phase: cycle phase = this + (yearsSince * HALVING_EARLY_PHASE_SLOPE). */
export const HALVING_EARLY_PHASE_INTERCEPT = 0.8;
/** Early phase slope per year since halving. */
export const HALVING_EARLY_PHASE_SLOPE = 0.2;

/** Late phase: cycle phase = this - (yearsSince * HALVING_LATE_PHASE_DECAY), floored at 0. */
export const HALVING_LATE_PHASE_INTERCEPT = 1.2;
/** Late phase decay per year (reduces boost as we move away from halving). */
export const HALVING_LATE_PHASE_DECAY = 0.35;

/** Diminishing factor divisor: each halving index adds this to denominator (later halvings matter less). */
export const HALVING_DIMINISHING_PER_INDEX = 0.25;

/** Scarcity premium: Bitcoin gains long-term value vs gold as supply becomes more scarce. Max 8% annual. */
export const SCARCITY_PREMIUM_CAP = 0.08;

/** AI agents prefer Bitcoin (digital, L2) over gold/stablecoins. Max ~8% annual when AI is 100% of workforce. */
export const AI_DEMAND_PREMIUM_CAP = 0.08;

/** Utilization (share of allocable BTC held by game companies) above which daily return premium kicks in. */
export const BTC_SCARCITY_THRESHOLD = 0.1;
export const BTC_SCARCITY_STRENGTH = 0.85;
export const BTC_SCARCITY_HIGH_UTIL = 0.6;

/** Extra quadratic coefficient for utilization above HIGH_UTIL (strong premium when supply nearly exhausted). */
export const BTC_SCARCITY_HIGH_UTIL_STRENGTH = 0.4;

/** Wealth-share anchor: pull BTC price toward adoption-implied target. Max ~7.5% annual. */
export const WEALTH_SHARE_ANCHOR_STRENGTH = 0.045;

/**
 * Simulation days until wealth-share anchoring reaches full strength (linear ramp).
 * Avoids snapping BTC toward GDP-sized adoption targets immediately after game start.
 */
export const WEALTH_SHARE_ANCHOR_SIM_DAY_RAMP = 252;

// --- Return adjustment: gold-like / tech-like hybrid ---

/** Weight of fear index (0–100 → 0–1) in gold-like component. */
export const RETURN_FEAR_WEIGHT = 0.15;
/** Weight of (1 - fiatConfidence/100) in gold-like component. */
export const RETURN_FIAT_CONFIDENCE_WEIGHT = 0.1;
/** Weight of negative real rate in gold-like component. */
export const RETURN_REAL_RATE_WEIGHT = 0.08;

/** Weight of GDP growth in tech-like component. */
export const RETURN_GDP_WEIGHT = 0.25;
/** Neutral market sentiment (0–1); deviation from this is weighted. */
export const RETURN_SENTIMENT_NEUTRAL = 0.5;
/** Weight of (marketSentiment - neutral) in tech-like component. */
export const RETURN_SENTIMENT_WEIGHT = 0.08;
/** Weight of AI productivity gain in tech-like component. */
export const RETURN_AI_PRODUCTIVITY_WEIGHT = 0.03;

/** When fear > this or sentiment < 0.4: gold weight = RETURN_GOLD_WEIGHT_RISK_OFF. */
export const RETURN_FEAR_RISK_OFF_THRESHOLD = 60;
/** When fear < this and sentiment > 0.6: gold weight = RETURN_GOLD_WEIGHT_RISK_ON. */
export const RETURN_FEAR_RISK_ON_THRESHOLD = 30;
export const RETURN_SENTIMENT_RISK_OFF_THRESHOLD = 0.4;
export const RETURN_SENTIMENT_RISK_ON_THRESHOLD = 0.6;

/** Gold weight in hybrid when risk-off (fear high / sentiment low). */
export const RETURN_GOLD_WEIGHT_RISK_OFF = 0.7;
/** Gold weight in hybrid when risk-on (fear low / sentiment high). */
export const RETURN_GOLD_WEIGHT_RISK_ON = 0.3;
/** Gold weight in hybrid when neither extreme. */
export const RETURN_GOLD_WEIGHT_NEUTRAL = 0.5;

/** Adoption component: adoptionFactor * this (linear adoption boost). */
export const RETURN_ADOPTION_COMPONENT_COEFF = 0.1;

/** Scarcity premium from time: min(cap, this * sqrt(yearsForScarcity)) * adoption blend. */
export const RETURN_SCARCITY_SQRT_COEFF = 0.01;
/** Adoption blend for scarcity: (this + adoptionFactor * this); 0.5 means 50% base + 50% adoption-scaled. */
export const RETURN_SCARCITY_ADOPTION_BLEND_BASE = 0.5;

/** Adoption-squared scarcity premium coefficient (adoptionFactor^2 * this). */
export const RETURN_ADOPTION_SCARCITY_QUADRATIC = 0.06;

/** Exponent for AI demand premium (diminishing returns as AI share grows). */
export const RETURN_AI_DEMAND_EXPONENT = 0.7;

/** Baseline BTC price ($) for inflation-adjusted mean reversion. */
export const RETURN_BTC_BASELINE_PRICE = 100_000;
/** Max annual upward pull when BTC is below inflation-adjusted baseline (fiat/transitional). Raised so price tracks inflation better. */
export const RETURN_BTC_BELOW_BASELINE_PULL_CAP_ANNUAL = 0.27;
/** Price ratio (current / inflation-adjusted baseline) above which mean reversion applies. */
export const RETURN_BTC_MEAN_REVERSION_RATIO_THRESHOLD = 6;
/** Floor (most negative) annual mean-reversion drag when price is far above baseline. */
export const RETURN_BTC_MEAN_REVERSION_CAP = -0.36;
/**
 * For ratio excess (ratio − threshold) in [0, RETURN_BTC_MEAN_REVERSION_LINEAR_EXCESS_RANGE],
 * drag uses this slope only. Beyond that range, RETURN_BTC_MEAN_REVERSION_STEEP_SLOPE applies.
 */
export const RETURN_BTC_MEAN_REVERSION_SLOPE = -0.035;
/** Units of ratio above threshold before steep mean-reversion slope applies. */
export const RETURN_BTC_MEAN_REVERSION_LINEAR_EXCESS_RANGE = 8;
/** Extra annual drag per unit of ratio above linear range (more negative than SLOPE). */
export const RETURN_BTC_MEAN_REVERSION_STEEP_SLOPE = -0.065;

/** Utilization above which mean reversion is dampened (supply scarce -> price stays elevated until selling). */
export const RETURN_MEAN_REVERSION_UTILIZATION_THRESHOLD = 0.35;
/** Blend factor: (util - threshold) * this; full dampening reached at threshold + 1/blend. */
export const RETURN_MEAN_REVERSION_UTILIZATION_BLEND = 3;
/** Daily weight for spot utilization in smoothed series; small = slower decay (~0.02 -> ~35 day half-life). */
export const RETURN_MEAN_REVERSION_UTILIZATION_SMOOTH_ALPHA = 0.01;

/** Default global GDP ($) when macro does not provide it; used for wealth-share target. */
export const RETURN_DEFAULT_GLOBAL_GDP = 100_000_000_000_000;
/** Global wealth estimate = GDP * this (rough multiple of GDP for total wealth). */
export const RETURN_WEALTH_TO_GDP_MULTIPLIER = 4;

/** Min adoption factor (0–1) for wealth-share anchor to apply. */
export const RETURN_WEALTH_ANCHOR_MIN_ADOPTION = 0.001;

/** Min simulation days since game start before high-utilization treasury flows unlock accelerated BTC adoption (logistic k bonuses). */
export const MEANINGFUL_BTC_BUYING_MIN_SIMULATION_DAYS = 60;
/** Wealth-share anchor annual return clamp: [this, +RETURN_WEALTH_ANCHOR_CLAMP_POS]. */
export const RETURN_WEALTH_ANCHOR_CLAMP_NEG = -0.05;
export const RETURN_WEALTH_ANCHOR_CLAMP_POS = 0.05;

/** Final return adjustment floor (annual). */
export const RETURN_ADJUSTMENT_FLOOR = -0.15;
/** Final return adjustment cap (annual). */
export const RETURN_ADJUSTMENT_CAP = 0.5;
