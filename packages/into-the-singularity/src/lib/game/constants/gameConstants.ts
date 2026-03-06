// Game-specific constants

/** Days in a year */
export const DAYS_PER_YEAR = 365;

/** No black swan event rolls for this many days after game start (grace period). */
export const BLACK_SWAN_GRACE_PERIOD_DAYS = 30;

/** No stock price warning for this many days after game start (grace period). */
export const STOCK_PRICE_WARNING_GRACE_PERIOD_DAYS = 60;

/** Days in a week */
export const DAYS_PER_WEEK = 7;

/** Weeks in a year */
export const WEEKS_PER_YEAR = 52;

/** Weeks per month (for decay conversion) */
export const WEEKS_PER_MONTH = WEEKS_PER_YEAR / 12;

/** Shares outstanding for valuation calculation */
export const SHARES_OUTSTANDING = 10_000_000;

/** Minimum shares outstanding after a buyback (allows more buyback headroom when share price is low). */
export const MIN_SHARES_OUTSTANDING = 10_000;

/** Exponential smoothing alpha for valuation: each day valuation = (1-alpha)*prev + alpha*capped. Lower = slower adjustment toward raw valuation. */
export const VALUATION_SMOOTHING_ALPHA = 0.2;

/** Daily idiosyncratic variance for share price (e.g. 0.002 = ±0.2% per day). Creates per-company chart variation. */
export const IDIOSYNCRATIC_DAILY_VARIANCE = 0.002;

/** Base annual salary multiplier */
export const BASE_ANNUAL_SALARY = 110_000;

/** Fraction of global labor force available to game companies; the rest is employed by non-participating economy. */
export const LABOR_AVAILABLE_TO_GAME_SHARE = 0.2;

/** Maximum share of global human population any single company may employ (1%). */
export const MAX_HUMAN_EMPLOYEES_PERCENT = 0.01;

/** Max human employees per company: floor(globalPopulation * MAX_HUMAN_EMPLOYEES_PERCENT). */
export function getMaxHumanEmployeesPerCompany(globalPopulation: number): number {
    return Math.max(0, Math.floor(globalPopulation * MAX_HUMAN_EMPLOYEES_PERCENT));
}

/** Infrastructure as fraction of human payroll (office, benefits, etc.). e.g. 0.35 = 35%. */
export const HUMAN_INFRASTRUCTURE_PERCENT = 0.38;

/** Infrastructure as fraction of AI services cost (hosting, APIs). e.g. 0.08 = 8%. */
export const AI_INFRASTRUCTURE_PERCENT = 0.08;

/** Maximum macro history days (5 years) */
export const MAX_HISTORY_DAYS = 1825;

/** Hard cap on macro history array length to avoid worker OOM in long games.
 * Needs to hold a full year at 3-day recording granularity (≈122 entries) plus
 * yearly anchors (5) and a margin. 150 covers all charts with room to spare. */
export const MAX_MACRO_HISTORY_ENTRIES = 150;

/** Max macro history entries sent in WebSocket broadcast. Chart data fetched on-demand via macro-history API. */
export const BROADCAST_MACRO_HISTORY_ENTRIES = 70;

/** Recent entries sent in broadcast for "current" displays. Chart data fetched on-demand via macro-history API. */
export const BROADCAST_MACRO_HISTORY_RECENT_ENTRIES = 7;

/** Macro history refresh intervals when on chart page (ms). Shorter so charts get full history sooner. */
export const MACRO_HISTORY_REFRESH_MS_WEEK_MONTH_YEAR = 2000;
export const MACRO_HISTORY_REFRESH_MS_5YEARS = 10000;

/** Keep companySharePrices on all retained macro history entries so Last Year and Last 5 Years
 * company share price charts have real data in every bucket (not just the last few months).
 * We cap at MAX_MACRO_HISTORY_ENTRIES so total size stays bounded. */
export const RECENT_FULL_MACRO_ENTRIES = MAX_MACRO_HISTORY_ENTRIES;

/** Macro history: 10 for last month (3-day) + 12 for last year (monthly) + 10 for last 5 years (half-yearly) */
export const RECENT_MONTH_DAYS = 30;
export const RECENT_YEAR_DAYS = 365;
export const RECENT_MONTH_GRANULARITY_DAYS = 3; // Every 3 days → 10 points for Last Month
export const MONTHLY_GRANULARITY_DAYS = 30; // Every 30 days → 12 points for Last Year
export const YEARLY_GRANULARITY_DAYS = 365; // Half-year boundaries → up to 10 points for Last 5 Years
export const DAILY_GRANULARITY_UNTIL_ENTRIES = 10; // First 10 entries: daily so "Last Month" chart fills quickly

/** R&D base cost for 1% progress ($10M) */
export const RD_BASE_COST_PER_PERCENT = 10_000_000;

/** R&D cost to unlock one industry patent ($10M) */
export const RD_BASE_COST_PER_PATENT = 10_000_000;

/** Multiplier for patent progress only (e.g. 0.5 = half speed vs other R&D). */
export const PATENT_PROGRESS_FACTOR = 0.1;

/** R&D spend (dollars) required per 1 point of product quality improvement (base; diminishing above 75) */
export const RND_DOLLARS_PER_QUALITY_POINT = 4_000_000;

/** Marketing spend (dollars) required per 1 point of brand improvement (base; diminishing above 75) */
export const MARKETING_DOLLARS_PER_BRAND_POINT = 2_000_000;

/** Starting product quality for new companies (0–100). Fluctuates with R&D and eng/mfg allocations. */
export const INITIAL_PRODUCT_QUALITY = 60;

/** Starting brand strength for new companies (0–100). Fluctuates with marketing allocation. */
export const INITIAL_BRAND_STRENGTH = 60;

/** Quality decay per month when eng+mfg are below threshold (points) */
export const QUALITY_DECAY_PER_MONTH = 9;

/** Brand decay per month when marketing is below threshold (points) */
export const BRAND_DECAY_PER_MONTH = 9;

/** Extra brand decay per month when marketing is exactly 0% (added to BRAND_DECAY_PER_MONTH) */
export const BRAND_DECAY_EXTRA_WHEN_ZERO_PER_MONTH = 4;

/** Multiplier applied to quality decay when eng+mfg are below threshold (R&D alone cannot keep quality at 100) */
export const QUALITY_DECAY_MULTIPLIER_WHEN_LOW_ENG_MFG = 2.5;

/** Below this quality, recovery bonus applies when eng+mfg are at or above threshold (recovery boost) */
export const QUALITY_RECOVERY_THRESHOLD = 20;

/** Bonus quality points per week when quality is below threshold and eng+mfg are at or above threshold (recovery boost) */
export const QUALITY_RECOVERY_BONUS_PER_WEEK = 2;

/** Below this brand strength, recovery bonus applies when marketing is at or above threshold (recovery boost) */
export const BRAND_RECOVERY_THRESHOLD = 20;

/** Bonus brand points per week when brand is below threshold and marketing is at or above threshold (recovery boost) */
export const BRAND_RECOVERY_BONUS_PER_WEEK = 2;

/** Proposal expiration days */
export const PROPOSAL_EXPIRATION_DAYS = 7;

/** Remove resolved/expired proposals older than this (reduces memory in long games) */
export const PROPOSAL_PRUNE_DAYS = 90;

/** Maximum policy decisions to retain (prevents unbounded growth in long games) */
export const MAX_POLICY_DECISIONS = 80;

/** Cap on occurredEventIds (prevents unbounded growth; preserves blocker IDs for event logic) */
export const MAX_OCCURRED_EVENT_IDS = 60;

/** Policy vote timeout in real time (ms). Time is paused until this expires or all vote. */
export const POLICY_VOTE_TIMEOUT_MS = 60 * 1000;

/** Energy throughput 2026 baseline (TW/day). */
export const ENERGY_THROUGHPUT_BASELINE_TW_PER_DAY = 18;

/** Median home price in BTC at game start / at Bitcoin standard transition (~5 BTC). */
export const MEDIAN_HOME_BTC_INITIAL = 5;

/** Multiplier to convert real estate index to median home price in USD. Index 400 -> $400k. */
export const MEDIAN_HOME_USD_PER_REAL_ESTATE_INDEX = 1000;

/** Policy vote timeout slider: min 0 (no vote), max 5m, step 30s (ms) */
export const POLICY_VOTE_TIMEOUT_MS_MIN = 0;
export const POLICY_VOTE_TIMEOUT_MS_MAX = 5 * 60 * 1000;
export const POLICY_VOTE_TIMEOUT_MS_STEP = 30 * 1000;

/** First mover bonus percentage (20%) */
export const FIRST_MOVER_BONUS = 0.2;

/** Maximum event log size (keep only recent events; reduced to limit worker heap in long games) */
export const MAX_EVENT_LOG_SIZE = 100;

/**
 * Market share redistribution (weekly, per industry).
 * Floor: active companies never go below this.
 */
export const MARKET_SHARE_FLOOR_PERCENT = 0.001;

/** Base per-company cap (%). With 2+ companies, no single company can exceed this. */
export const MARKET_SHARE_BASE_CAP_PERCENT = 50;

/** At full regulation (1.0), cap is reduced by this many percentage points from base. */
export const MARKET_SHARE_CAP_REDUCTION_BY_REGULATION = 20;

/** Smoothing: blend current share with target (alpha = fraction toward target per week). */
export const MARKET_SHARE_SMOOTHING_ALPHA = 0.15;

/** Competitiveness score of the synthetic "rest of market" per industry. Higher = players hold less share and grow more slowly. */
export const REST_OF_MARKET_COMPETITIVENESS = 100;

/** Max discretionary as multiple of person-cost (payroll + human infra). Keeps person-cost at a minimum share of total. Early years only. */
export const MAX_DISCRETIONARY_AS_MULTIPLE_OF_PERSON_COST = 3.5;

/** Discretionary cap only active when yearsElapsed is below this (first few game years). */
export const DISCRETIONARY_CAP_YEARS = 2;

/** Cap is not applied when total headcount (human + AI equiv) is below this, so companies can ramp toward target (e.g. 2000). */
export const DISCRETIONARY_CAP_MIN_HEADCOUNT = 600;

/** Base scale factor for TAM when computing revenue. Multiplied by industry and time factors; see getEffectiveTamRevenueScale. */
export const TAM_REVENUE_SCALE_BASE = 0.04;

/** Max time multiplier for revenue scale (e.g. 1.4 = scale grows 40% over time). */
export const TAM_REVENUE_SCALE_TIME_CAP = 1.4;

/** Annual growth in revenue scale (e.g. 0.025 = +2.5% per year as economy/tech matures). */
export const TAM_REVENUE_SCALE_ANNUAL_GROWTH = 0.025;

/** Min cash for restart floor (company must have this much to use restart budget when headcount is 0). */
export const MIN_RESTART_CASH = 500_000;

/** Min weekly discretionary when headcount is 0 and cash above threshold. Allows hiring to restart revenue. */
export const MIN_RESTART_WEEKLY_BUDGET = 100_000;

/** Max human employees that can be hired in one week when growing toward target (avoids decade-long ramp from 1). */
export const MAX_WEEKLY_HUMAN_HIRE = 120;

/** Reference headcount at which workforce revenue multiplier is 1.0 (sqrt scale). */
export const REFERENCE_HEADCOUNT_FOR_REVENUE = 50;

/** Minimum workforce revenue multiplier (cap for small headcount). */
export const WORKFORCE_REVENUE_MULTIPLIER_MIN = 0.5;

/** Maximum workforce revenue multiplier (cap for large headcount). */
export const WORKFORCE_REVENUE_MULTIPLIER_MAX = 2.0;

/**
 * Human-equivalent weight per AI tier for headcount and revenue.
 * Assistants augment (0.5x); workers/managers/executives replace at 1x, 3x, 10x.
 */
export const AI_EQUIVALENT_WEIGHTS = {
    assistants: 0.5,
    workers: 1.0,
    managers: 3.0,
    executives: 10.0
} as const;

/** Broadcast payload limits (WebSocket worker). Smaller values reduce worker heap pressure. */
export const BROADCAST_EVENT_LOG_ENTRIES = 30;

export * from './bitcoinConstants';
