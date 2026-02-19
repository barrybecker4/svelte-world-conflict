// Game-specific constants

/** Days in a year */
export const DAYS_PER_YEAR = 365;

/** No black swan event rolls for this many days after game start (grace period). */
export const BLACK_SWAN_GRACE_PERIOD_DAYS = 30;

/** Days in a week */
export const DAYS_PER_WEEK = 7;

/** Weeks in a year */
export const WEEKS_PER_YEAR = 52;

/** Weeks per month (for decay conversion) */
export const WEEKS_PER_MONTH = WEEKS_PER_YEAR / 12;

/** Shares outstanding for valuation calculation */
export const SHARES_OUTSTANDING = 1_000_000;

/** Base annual salary multiplier */
export const BASE_ANNUAL_SALARY = 100_000;

/** Fraction of global labor force available to game companies; the rest is employed by non-participating economy. */
export const LABOR_AVAILABLE_TO_GAME_SHARE = 0.2;

/** Infrastructure as fraction of human payroll (office, benefits, etc.). e.g. 0.30 = 30%. */
export const HUMAN_INFRASTRUCTURE_PERCENT = 0.3;

/** Infrastructure as fraction of AI services cost (hosting, APIs). e.g. 0.05 = 5%. */
export const AI_INFRASTRUCTURE_PERCENT = 0.05;

/** Maximum macro history days (5 years) */
export const MAX_HISTORY_DAYS = 1825;

/** Hard cap on macro history array length to avoid worker OOM in long games */
export const MAX_MACRO_HISTORY_ENTRIES = 500;

/** Max macro history entries sent in WebSocket broadcast (reduces payload and client memory) */
export const BROADCAST_MACRO_HISTORY_ENTRIES = 400;

/** Granularity thresholds for macro history sampling */
export const RECENT_YEAR_DAYS = 365; // Most recent year uses weekly granularity
export const WEEKLY_GRANULARITY_DAYS = 7; // Record weekly for most recent year
export const MONTHLY_GRANULARITY_DAYS = 30; // Record monthly for years 2-5

/** R&D base cost for 1% progress ($10M) */
export const RD_BASE_COST_PER_PERCENT = 10_000_000;

/** R&D cost to unlock one industry patent ($5M) */
export const RD_BASE_COST_PER_PATENT = 5_000_000;

/** R&D spend (dollars) required per 1 point of product quality improvement (base; diminishing above 85) */
export const RND_DOLLARS_PER_QUALITY_POINT = 2_500_000;

/** Marketing spend (dollars) required per 1 point of brand improvement (base; diminishing above 85) */
export const MARKETING_DOLLARS_PER_BRAND_POINT = 1_250_000;

/** Starting product quality for new companies (0–100). Fluctuates with R&D and eng/mfg allocations. */
export const INITIAL_PRODUCT_QUALITY = 60;

/** Starting brand strength for new companies (0–100). Fluctuates with marketing allocation. */
export const INITIAL_BRAND_STRENGTH = 60;

/** Quality decay per month when eng+mfg are below threshold (points) */
export const QUALITY_DECAY_PER_MONTH = 4;

/** Brand decay per month when marketing is below threshold (points) */
export const BRAND_DECAY_PER_MONTH = 4;

/** Extra brand decay per month when marketing is exactly 0% (added to BRAND_DECAY_PER_MONTH) */
export const BRAND_DECAY_EXTRA_WHEN_ZERO_PER_MONTH = 3;

/** Multiplier applied to quality decay when eng+mfg are below threshold (R&D alone cannot keep quality at 100) */
export const QUALITY_DECAY_MULTIPLIER_WHEN_LOW_ENG_MFG = 1.5;

/** Proposal expiration days */
export const PROPOSAL_EXPIRATION_DAYS = 7;

/** Remove resolved/expired proposals older than this (reduces memory in long games) */
export const PROPOSAL_PRUNE_DAYS = 90;

/** Maximum policy decisions to retain (prevents unbounded growth in long games) */
export const MAX_POLICY_DECISIONS = 100;

/** Policy vote timeout in real time (ms). Time is paused until this expires or all vote. */
export const POLICY_VOTE_TIMEOUT_MS = 60 * 1000;

/** First mover bonus percentage (20%) */
export const FIRST_MOVER_BONUS = 0.2;

/** Maximum event log size (keep only recent events) */
export const MAX_EVENT_LOG_SIZE = 500;

/**
 * Market share redistribution (weekly, per industry).
 * Floor: active companies never go below this.
 */
export const MARKET_SHARE_FLOOR_PERCENT = 0.01;

/** Base per-company cap (%). With 2+ companies, no single company can exceed this. */
export const MARKET_SHARE_BASE_CAP_PERCENT = 50;

/** At full regulation (1.0), cap is reduced by this many percentage points from base. */
export const MARKET_SHARE_CAP_REDUCTION_BY_REGULATION = 20;

/** Smoothing: blend current share with target (alpha = fraction toward target per week). */
export const MARKET_SHARE_SMOOTHING_ALPHA = 0.15;

/** Competitiveness score of the synthetic "rest of market" per industry. Higher = players hold less share and grow more slowly. */
export const REST_OF_MARKET_COMPETITIVENESS = 100;

/**
 * Broadcast payload limits (WebSocket worker). Event log trimmed; macro history sent in full
 * so "Last 5 Years" chart does not flicker between tick and WebSocket updates.
 */
export const BROADCAST_EVENT_LOG_ENTRIES = 50;

/** Theoretical Bitcoin supply cap (21M). Mined gradually; some lost; after ~2028 lost ~= mined. */
export const BTC_MAX_SUPPLY = 21_000_000;

/** Available supply for game dynamics. Safe approximation: ~18.7M (accounts for unmined + lost). */
export const BTC_AVAILABLE_SUPPLY = 18_700_000;

/** Fraction of circulating supply held by external market (retail, institutions, hodlers).
 * Game companies compete for the remaining (1 - EXTERNAL_BTC_HOLDING_FRACTION).
 */
export const EXTERNAL_BTC_HOLDING_FRACTION = 0.75;

/** When allocable supply gets scarce, price escalates. Base multiplier at utilization=1. */
export const BTC_SCARCITY_BASE_MULTIPLIER = 75;

/** Scarcity price exponent: multiplier = base * (totalHeld/maxGameHoldings)^exponent. */
export const BTC_SCARCITY_EXPONENT = 3;

/** Utilization above which an extra critical multiplier applies (near-exhaustion). */
export const BTC_SCARCITY_CRITICAL_UTILIZATION = 0.9;

/** Extra price multiplier when utilization >= BTC_SCARCITY_CRITICAL_UTILIZATION. */
export const BTC_SCARCITY_CRITICAL_MULTIPLIER = 8;

/** Minimum quantity (coins) for a trade to have material impact on price. */
export const LARGE_BTC_TRADE_THRESHOLD = 1_000;

/** Price impact per each LARGE_BTC_TRADE_THRESHOLD-sized chunk. Applied when quantity >= threshold. */
export const BTC_TRADE_IMPACT_PER_THRESHOLD = 0.02;

/** Max price impact per single trade (cap at ±25%). */
export const BTC_MAX_TRADE_IMPACT = 0.25;

/** Utilization above which price impact is boosted (0.5 = 50% of allocable supply held). */
export const BTC_UTILIZATION_IMPACT_BOOST_THRESHOLD = 0.5;

/** When utilization > threshold, impact multiplied by 1 + (utilization - threshold) * this. */
export const BTC_UTILIZATION_IMPACT_BOOST_STRENGTH = 2;
