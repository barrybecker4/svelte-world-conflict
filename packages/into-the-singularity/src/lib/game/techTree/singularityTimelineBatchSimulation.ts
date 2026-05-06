/**
 * Headless singularity-timing benchmark (Phase 6): seeded `Math.random` while advancing global tech,
 * mirroring [`techTreeBalance.test.ts`](__tests__/techTreeBalance.test.ts). Used by that suite and by
 * `scripts/singularity-batch-report.ts` for HTML/JSON summaries.
 *
 * Policy outcomes follow **Game Settings → Policy Scenario** (`PolicyScenarioId` or None), with
 * milestone-gated resolution aligned to `getPolicyScenarioResolution` + `queuePolicyQuestionsForMilestone`.
 */

import { RandomNumberGenerator } from 'multiplayer-framework/shared';
import type { GameState } from '$lib/game/types';
import type { PolicyScenarioId } from '$lib/game/types/policy';
import { POLICY_SCENARIO_IDS, getPolicyScenarioResolution } from '$lib/game/policy/policyScenarios';
import { getPolicyQuestionsForMilestone } from '$lib/game/policy/policyQuestions';
import {
    applyScenarioBaseProbabilityPolicy,
    applyScenarioDeterministicPolicy
} from '$lib/game/policy/policyResolution';
import { minimalGameState, minimalMacro } from '$lib/game/ai/__tests__/aiTestHelpers';
import { TECH_CATEGORIES } from '$lib/game/techTree/techTreeMilestonesTypes';
import { updateBitcoinAdoption, updateFiatConfidence, checkMonetaryStandardTransition } from '$lib/game/macro/macroIndicators';
import { getBitcoinTransitionPath } from '$lib/game/macro/bitcoinTransitionPath';
import { aggregateCompanyBtcHoldings } from '$lib/game/macro/runtime/updateCadence';
import { updateGlobalAIPopulation } from '$lib/game/macro/runtime/aiPopulation';
import { TECH_MILESTONES, advanceGlobalTech } from '$lib/game/techTree/techTree';
import { wouldTransitionToBitcoin } from '$lib/game/macro/indicators/monetaryTransition';
import type { BtcTransitionPath } from '$lib/game/types';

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
    /** True when BTC transition follows crisis/emergency path (`btcTransitionPath === 'crisis'`). */
    btcEmergencyPath: boolean;
    /** Mirrors production game end categories used in historical stats. */
    endReason: 'last_standing' | 'end_year' | 'tie' | 'singularity' | 'humanity_wipeout' | 'all_humans_out';
    achievedMilestoneDates: Record<string, string>;
};

function seededRandom(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

function buildHeadlessGameState(scenario: SingularityBatchPolicyScenario): GameState {
    const base = minimalGameState();
    const start = new Date(SINGULARITY_TIMELINE_START_ISO);
    const initialBtcUsd = base.config.initialAssetPrices.bitcoinPrice;
    return minimalGameState({
        currentDate: new Date(start),
        config: {
            ...base.config,
            policyScenario: scenario === 'none' ? undefined : scenario
        },
        macro: minimalMacro({
            achievedMilestones: ['advanced_llms'],
            achievedMilestoneDates: { advanced_llms: start.toISOString() },
            techProgressMultiplier: Object.fromEntries(TECH_CATEGORIES.map(category => [category, 1])),
            initialBitcoinPrice: initialBtcUsd
        })
    });
}

function runHeadlessDailyMacroBitcoinSlice(state: GameState): void {
    const macro = state.macro;
    macro.companyBtcHoldings = aggregateCompanyBtcHoldings(state);
    updateBitcoinAdoption(macro, state);
    updateFiatConfidence(macro, state);
    checkMonetaryStandardTransition(macro, state);
}

/**
 * Resolves policy questions for a milestone like `queuePolicyQuestionsForMilestone`: chained deterministic /
 * `base_probability` passes, then headless `base_probability` rolls for remaining `player_vote` questions.
 */
function resolvePoliciesForMilestoneHeadless(
    state: GameState,
    milestoneId: string,
    scenario: SingularityBatchPolicyScenario,
    simulationRng: RandomNumberGenerator,
    nowMs: number
): void {
    const macro = state.macro;
    for (;;) {
        const questions = getPolicyQuestionsForMilestone(milestoneId, macro.policyDecisions, macro.policyOutcomeLedger);
        let didAuto = false;
        for (const question of questions) {
            if (macro.resolvedPolicyQuestionIds?.has(question.id)) continue;

            const resolution =
                scenario === 'none'
                    ? ({ kind: 'base_probability' } as const)
                    : getPolicyScenarioResolution(scenario, question);

            if (resolution.kind === 'deterministic') {
                applyScenarioDeterministicPolicy(state, macro, question, resolution.outcome, nowMs, simulationRng);
                didAuto = true;
                break;
            }
            if (resolution.kind === 'base_probability') {
                applyScenarioBaseProbabilityPolicy(state, macro, question, nowMs, simulationRng);
                didAuto = true;
                break;
            }
        }
        if (didAuto) continue;

        const pending = getPolicyQuestionsForMilestone(milestoneId, macro.policyDecisions, macro.policyOutcomeLedger);
        for (const question of pending) {
            if (macro.resolvedPolicyQuestionIds?.has(question.id)) continue;
            applyScenarioBaseProbabilityPolicy(state, macro, question, nowMs, simulationRng);
        }
        break;
    }
}

function resolvePoliciesForNewMilestones(
    state: GameState,
    scenario: SingularityBatchPolicyScenario,
    newlyAchievedIds: string[],
    simulationRng: RandomNumberGenerator,
    nowMs: number
): void {
    for (const milestoneId of newlyAchievedIds) {
        resolvePoliciesForMilestoneHeadless(state, milestoneId, scenario, simulationRng, nowMs);
    }
}

function executeScenario(scenario: SingularityBatchPolicyScenario, random01: () => number): SingularityTimelineRunResult {
    const simulationRng = { next: () => random01() } as unknown as RandomNumberGenerator;
    const state = buildHeadlessGameState(scenario);
    const macro = state.macro;
    resolvePoliciesForNewMilestones(state, scenario, [...macro.achievedMilestones], simulationRng, 0);
    const catalog = structuredClone(TECH_MILESTONES);
    const start = new Date(SINGULARITY_TIMELINE_START_ISO);
    let date = new Date(start);
    let lastSeenAchievedCount = macro.achievedMilestones.length;
    let bitcoinTransitionGateDays: number | null = null;
    let btcTransitionPath: BtcTransitionPath | null = null;
    for (let day = 0; day < SINGULARITY_TIMELINE_MAX_DAYS; day++) {
        state.currentDate = date;
        runHeadlessDailyMacroBitcoinSlice(state);
        advanceGlobalTech(macro, date, catalog, day);
        updateGlobalAIPopulation(macro, date.getUTCFullYear());
        if (macro.achievedMilestones.length > lastSeenAchievedCount) {
            const newly = macro.achievedMilestones.slice(lastSeenAchievedCount);
            lastSeenAchievedCount = macro.achievedMilestones.length;
            resolvePoliciesForNewMilestones(state, scenario, newly, simulationRng, 0);
        }
        if (bitcoinTransitionGateDays === null && wouldTransitionToBitcoin(macro)) {
            bitcoinTransitionGateDays = day + SINGULARITY_TIMELINE_DAY_OFFSET;
            btcTransitionPath = getBitcoinTransitionPath(macro);
        }
        if (macro.achievedMilestones.includes('singularity')) {
            return {
                singularityDays: day + SINGULARITY_TIMELINE_DAY_OFFSET,
                bitcoinTransitionGateDays,
                btcEmergencyPath: btcTransitionPath === 'crisis',
                endReason: 'singularity',
                achievedMilestoneDates: macro.achievedMilestoneDates ?? {}
            };
        }
        if (macro.extinctionReached) {
            return {
                singularityDays: day + SINGULARITY_TIMELINE_DAY_OFFSET,
                bitcoinTransitionGateDays,
                btcEmergencyPath: btcTransitionPath === 'crisis',
                endReason: 'humanity_wipeout',
                achievedMilestoneDates: macro.achievedMilestoneDates ?? {}
            };
        }
        date = new Date(date.getTime() + 86_400_000);
    }
    return {
        singularityDays: SINGULARITY_TIMELINE_MAX_DAYS + SINGULARITY_TIMELINE_DAY_OFFSET,
        bitcoinTransitionGateDays,
        btcEmergencyPath: btcTransitionPath === 'crisis',
        endReason: 'end_year',
        achievedMilestoneDates: macro.achievedMilestoneDates ?? {}
    };
}

/**
 * Runs the singularity-timing scenario with PRNG-driven `Math.random` for compatibility with `advanceGlobalTech`.
 */
export function runSingularityTimelineScenario(
    seed: number,
    scenario: SingularityBatchPolicyScenario
): SingularityTimelineRunResult {
    const rng = seededRandom(seed);
    const originalRandom = Math.random;
    Math.random = () => rng();
    try {
        return executeScenario(scenario, () => rng());
    } finally {
        Math.random = originalRandom;
    }
}

export function runSingularityTimelineToDays(seed: number, scenario: SingularityBatchPolicyScenario): number {
    return runSingularityTimelineScenario(seed, scenario).singularityDays;
}

/** Approximate headline calendar year of singularity from run start constant. */
export function singularityResultCalendarYear(result: Pick<SingularityTimelineRunResult, 'singularityDays'>): number {
    return 2026 + result.singularityDays / 365.25;
}

export function bitcoinTransitionGateCalendarYear(days: number | null): number | null {
    if (days == null || !Number.isFinite(days)) return null;
    return 2026 + days / 365.25;
}

export function median(values: number[]): number {
    const sorted = [...values].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 0 ? ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2 : (sorted[mid] ?? 0);
}

export function percentile(values: number[], p: number): number {
    if (values.length === 0) return Number.NaN;
    const sorted = [...values].sort((a, b) => a - b);
    const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor((sorted.length - 1) * p)));
    return sorted[idx] ?? Number.NaN;
}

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
};

export function summarizePathRows(
    rows: Array<{
        scenario: SingularityBatchPolicyScenario;
        singularityDays: number;
        bitcoinTransitionGateDays?: number | null;
    }>
): Map<SingularityBatchPolicyScenario, PathBatchStats> {
    const byScenario = new Map<SingularityBatchPolicyScenario, number[]>();
    const btcByScenario = new Map<SingularityBatchPolicyScenario, number[]>();
    for (const s of SINGULARITY_BATCH_POLICY_SCENARIOS) {
        byScenario.set(s, []);
        btcByScenario.set(s, []);
    }
    for (const r of rows) {
        byScenario.get(r.scenario)?.push(r.singularityDays);
        const b = r.bitcoinTransitionGateDays ?? null;
        if (b != null) btcByScenario.get(r.scenario)?.push(b);
    }
    const out = new Map<SingularityBatchPolicyScenario, PathBatchStats>();
    for (const scenario of SINGULARITY_BATCH_POLICY_SCENARIOS) {
        const days = byScenario.get(scenario) ?? [];
        if (days.length === 0) continue;
        const years = days.map(d => singularityResultCalendarYear({ singularityDays: d }));
        const btc = btcByScenario.get(scenario) ?? [];
        const btcMed = btc.length === 0 ? null : median(btc);
        out.set(scenario, {
            scenario,
            n: days.length,
            medianDays: median(days),
            medianCalendarYear: median(years),
            minYear: Math.min(...years),
            maxYear: Math.max(...years),
            p25Year: percentile(years, 0.25),
            p75Year: percentile(years, 0.75),
            medianBitcoinTransitionGateDays: btcMed,
            medianBitcoinTransitionGateYear: btcMed == null ? null : bitcoinTransitionGateCalendarYear(btcMed),
            runsWithBitcoinTransitionGate: btc.length
        });
    }
    return out;
}
