// Game-specific constants

/** Days in a year */
export const DAYS_PER_YEAR = 365;

/** Days in a week */
export const DAYS_PER_WEEK = 7;

/** Weeks in a year */
export const WEEKS_PER_YEAR = 52;

/** Shares outstanding for valuation calculation */
export const SHARES_OUTSTANDING = 1_000_000;

/** Base annual salary multiplier */
export const BASE_ANNUAL_SALARY = 100_000;

/** Infrastructure cost per employee per year */
export const INFRASTRUCTURE_PER_EMPLOYEE = 10_000;

/** Maximum macro history days (5 years) */
export const MAX_HISTORY_DAYS = 1825;

/** Granularity thresholds for macro history sampling */
export const RECENT_YEAR_DAYS = 365; // Most recent year uses weekly granularity
export const WEEKLY_GRANULARITY_DAYS = 7; // Record weekly for most recent year
export const MONTHLY_GRANULARITY_DAYS = 30; // Record monthly for years 2-5

/** R&D base cost for 1% progress ($10M) */
export const RD_BASE_COST_PER_PERCENT = 10_000_000;

/** R&D cost to unlock one industry patent ($5M) */
export const RD_BASE_COST_PER_PATENT = 5_000_000;

/** Quality improvement per $1M R&D spend */
export const QUALITY_IMPROVEMENT_PER_MILLION = 1;

/** Brand improvement per $500K marketing spend */
export const BRAND_IMPROVEMENT_PER_500K = 1;

/** Quality decay per month if no R&D (points) */
export const QUALITY_DECAY_PER_MONTH = 1;

/** Brand decay per month if no marketing (points) */
export const BRAND_DECAY_PER_MONTH = 0.5;

/** Proposal expiration days */
export const PROPOSAL_EXPIRATION_DAYS = 7;

/** Policy vote timeout in real time (ms). Time is paused until this expires or all vote. */
export const POLICY_VOTE_TIMEOUT_MS = 2 * 60 * 1000;

/** First mover bonus percentage (20%) */
export const FIRST_MOVER_BONUS = 0.2;

/** Maximum event log size (keep only recent events) */
export const MAX_EVENT_LOG_SIZE = 500;

/**
 * Broadcast payload limits (WebSocket worker has ~128MB heap).
 * Trim history in live updates to avoid worker OOM; clients get full state from GET /state.
 */
export const BROADCAST_MACRO_HISTORY_ENTRIES = 30;
export const BROADCAST_EVENT_LOG_ENTRIES = 50;
