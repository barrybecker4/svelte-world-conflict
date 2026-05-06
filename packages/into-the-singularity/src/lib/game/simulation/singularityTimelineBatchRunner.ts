import type { RandomNumberGenerator } from 'multiplayer-framework/shared';
import type { GameState } from '$lib/game/types';
import type { BtcTransitionPath } from '$lib/game/types';
import { getPolicyScenarioResolution } from '$lib/game/policy/policyScenarios';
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
import {
    SINGULARITY_TIMELINE_DAY_OFFSET,
    SINGULARITY_TIMELINE_MAX_DAYS,
    SINGULARITY_TIMELINE_START_ISO,
    type SingularityBatchPolicyScenario,
    type SingularityTimelineRunResult
} from './singularityTimelineBatchTypes';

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
