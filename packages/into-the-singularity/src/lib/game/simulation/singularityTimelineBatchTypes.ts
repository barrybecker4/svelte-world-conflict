import type { PolicyScenarioId } from '$lib/game/types/policy';
import type { Industry } from '$lib/game/types/core';
import type { MacroState } from '$lib/game/types/macro/state';
import { POLICY_SCENARIO_IDS } from '$lib/game/policy/policyScenarios';
import type { BtcTransitionReasonId } from '$lib/game/macro/bitcoinTransitionPath';
export type { BtcTransitionReasonId } from '$lib/game/macro/bitcoinTransitionPath';

/** Subset of macro passed to currency formatters for batch-report display. */
export type SingularityBatchMacroCurrencyContext = Pick<
    MacroState,
    | 'monetaryStandard'
    | 'assetPrices'
    | 'btcPerDollarAtTransition'
    | 'btcCirculatingSupply'
    | 'globalGdp'
    | 'yearsOnBtcStandard'
    | 'btcDeflationRate'
>;

/**
 * Leading active company at end of a full batch simulation run.
 * Money fields match in-game storage: **USD** on `fiat` and on `transitional` (pre-conversion books),
 * **native BTC** after company conversion (`macroCurrency.monetaryStandard === 'bitcoin'`).
 */
export type SingularityBatchLeadingCompany = {
    name: string;
    industry: Industry;
    humanEmployees: number;
    netWorth: number;
    valuation: number;
    cash: number;
    annualRevenue: number;
    sharePrice: number;
};

/** Matches Configuration UI: preset scenario or None (player-vote world → headless base-probability rolls). */
export type SingularityBatchPolicyScenario = PolicyScenarioId | 'none';

export const SINGULARITY_BATCH_POLICY_SCENARIOS: readonly SingularityBatchPolicyScenario[] = [
    'none',
    ...POLICY_SCENARIO_IDS
];

/** Match test horizon: supports slow timelines + variance. */
export const SINGULARITY_TIMELINE_MAX_DAYS = 112 * 365;

/** Game calendar start for the benchmark (matches tests). */
export const SINGULARITY_TIMELINE_START_ISO = '2026-01-01T00:00:00.000Z';

/** Added to simulation day index so reported “days” align with legacy singularity balance tests. */
export const SINGULARITY_TIMELINE_DAY_OFFSET = 49;

export type SingularityTimelineRunResult = {
    singularityDays: number;
    /**
     * In-game days (same offset convention as `singularityDays`) until `wouldTransitionToBitcoin(macro)` first holds
     * after the daily headless macro slice (Bitcoin adoption + fiat confidence + monetary-standard transition
     * check — same ingredients as `updateMacroEconomy` for this subsystem).
     * Full `monetaryStandard === 'bitcoin'` still requires conversion events; this is the same eligibility gate as
     * `triggerBitcoinTransitionClock` in production.
     */
    bitcoinTransitionGateDays: number | null;
    /**
     * True when BTC transition follows crisis/emergency path (`btcTransitionPath === 'crisis'`),
     * false when BTC gate is reached through standard path, null when BTC gate is never reached.
     */
    btcEmergencyPath: boolean | null;
    /** Crisis predicate(s) that were true when path was selected. Empty for gradual or no-gate runs. */
    btcTransitionReasons: BtcTransitionReasonId[];
    /** Mirrors production game end categories used in historical stats. */
    endReason: 'last_standing' | 'end_year' | 'tie' | 'singularity' | 'humanity_wipeout' | 'all_humans_out';
    achievedMilestoneDates: Record<string, string>;
    /** Full-simulation runs only: richest active company at game end; timeline headless runs omit. */
    leadingCompany?: SingularityBatchLeadingCompany | null;
    /** Macro fields needed to format `leadingCompany` money in BTC vs USD; null with timeline runs. */
    macroCurrency?: SingularityBatchMacroCurrencyContext | null;
};

export type PathBatchStats = {
    scenario: SingularityBatchPolicyScenario;
    n: number;
    medianDays: number;
    medianCalendarYear: number;
    minYear: number;
    maxYear: number;
    p25Year: number;
    p75Year: number;
    /** Median among runs that hit the gate within the horizon; null if none. */
    medianBitcoinTransitionGateDays: number | null;
    medianBitcoinTransitionGateYear: number | null;
    runsWithBitcoinTransitionGate: number;
    runsWithBtcEmergencyPath: number;
    runsWithBtcGradualPath: number;
    runsWithBtcPathUnknown: number;
    emergencyShareOfGateRuns: number | null;
    gradualShareOfGateRuns: number | null;
    btcCrisisReasonCounts: Record<BtcTransitionReasonId, number>;
    /** Runs that recorded a leading company (full simulation with ≥1 active company). */
    runsWithLeadingCompany: number;
    /** Leading-company runs on pure fiat (USD book; no BTC display conversion). */
    runsLeadingCompanyFiatBook: number;
    /**
     * Runs included in BTC-style aggregates: `monetaryStandard === 'bitcoin'` (native BTC book) or
     * `transitional` with a positive BTC/USD price (USD book shown as BTC via spot price).
     */
    runsLeadingCompanyBtcDisplayBook: number;
    /** Mean among fiat-only runs (USD). */
    avgLeadingNetWorthUsd: number | null;
    avgLeadingValuationUsd: number | null;
    avgLeadingCashUsd: number | null;
    /**
     * Mean BTC-style figure: native BTC on `bitcoin` standard, else `usd / assetPrices.bitcoin` on
     * `transitional` when price is available. Null if no such runs.
     */
    avgLeadingNetWorthBtc: number | null;
    avgLeadingValuationBtc: number | null;
    avgLeadingCashBtc: number | null;
};
