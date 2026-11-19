/**
 * Singularity-timeline batch runner offers two simulation paths:
 *
 *  1. **Headless tech / macro slice** (`runHeadlessDailyMacroBitcoinSlice` + `executeScenario`):
 *     A stripped-down loop that runs only the tech tree, daily macro / bitcoin slice, and policy
 *     resolution. Fast and deterministic; useful for tech-tree balance benchmarks where the
 *     company-level simulation is irrelevant.
 *
 *  2. **Full simulation path** (`executeFullSimulationScenario`): Drives `GameLoop` /
 *     `advanceSimulationTick` from `#lib/server`. Honors all server-side rules (tick pipeline,
 *     workforce, market, policy, game-end) but is significantly slower. Used when the benchmark
 *     must reflect the actual gameplay path end-to-end.
 *
 *  Shared fixtures (`minimalGameState`, `minimalMacro`) live in `#lib/game/fixtures/...` rather
 *  than the AI tests folder so this production module does not import from a `__tests__` directory.
 */

import type { RandomNumberGenerator } from 'multiplayer-framework/shared';
import type { GameState, MacroState } from '#lib/game/types.js';
import type { BtcTransitionPath } from '#lib/game/types.js';
import type {
    AiCompanyPreset,
    GameConfiguration,
    PlayerRecord,
    PlayerSetup,
    PlayerSlot,
    GameRecord
} from '#lib/game/types.js';
import { AI_COMPANY_PRESET_LABELS } from '#lib/game/constants/config/defaultGameConfig.js';
import { getPolicyScenarioResolution } from '#lib/game/policy/policyScenarios/index.js';
import { getPolicyQuestionsForMilestone } from '#lib/game/policy/policyQuestions.js';
import {
    applyScenarioBaseProbabilityPolicy,
    applyScenarioDeterministicPolicy
} from '#lib/game/policy/policyResolution.js';
import { minimalGameState, minimalMacro } from '#lib/game/fixtures/minimalGameStateFixture.js';
import { TECH_CATEGORIES } from '#lib/game/techTree/techTreeMilestonesTypes.js';
import {
    updateBitcoinAdoption,
    updateFiatConfidence,
    checkMonetaryStandardTransition
} from '#lib/game/macro/macroIndicators.js';
import { getBitcoinTransitionPathDecision } from '#lib/game/macro/bitcoinTransitionPath.js';
import { refreshBitcoinSupplyLedgerInMacro } from '#lib/game/macro/runtime/updateCadence.js';
import { updateGlobalAIPopulation } from '#lib/game/macro/runtime/aiPopulation.js';
import { TECH_MILESTONES, advanceGlobalTech } from '#lib/game/techTree/techTree.js';
import { wouldTransitionToBitcoin } from '#lib/game/macro/indicators/monetaryTransition.js';
import { createInitialGameStateFromSlots } from '#lib/game/state/gameStateFactory.js';
import { assignSimulationSeedToGameState } from '#lib/game/simulation/simulationRng.js';
import { advanceSimulation } from '#lib/game/simulation/advanceSimulation.js';
import { hydrateGameState, createSharePriceSidecar } from '#lib/game/simulation/hydrateGameState.js';
import {
    SINGULARITY_TIMELINE_DAY_OFFSET,
    SINGULARITY_TIMELINE_MAX_DAYS,
    SINGULARITY_TIMELINE_START_ISO,
    type SingularityBatchLeadingCompany,
    type SingularityBatchMacroCurrencyContext,
    type SingularityBatchPolicyScenario,
    type SingularityTimelineRunResult
} from './singularityTimelineBatchTypes';
import { DAYS_PER_YEAR } from '#lib/game/constants/gameConstants.js';

function pickMacroCurrencyContext(macro: MacroState): SingularityBatchMacroCurrencyContext {
    return {
        monetaryStandard: macro.monetaryStandard,
        assetPrices: { ...macro.assetPrices },
        btcPerDollarAtTransition: macro.btcPerDollarAtTransition,
        btcCirculatingSupply: macro.btcCirculatingSupply,
        globalGdp: macro.globalGdp,
        yearsOnBtcStandard: macro.yearsOnBtcStandard,
        btcDeflationRate: macro.btcDeflationRate
    };
}

function leadingCompanySnapshotFromState(state: GameState): {
    leadingCompany: SingularityBatchLeadingCompany | null;
    macroCurrency: SingularityBatchMacroCurrencyContext;
} {
    const macroCurrency = pickMacroCurrencyContext(state.macro);
    const active = [...state.companies.values()].filter(c => c.status === 'active');
    if (active.length === 0) {
        return { leadingCompany: null, macroCurrency };
    }
    const sorted = [...active].sort((a, b) => (b.netWorth ?? 0) - (a.netWorth ?? 0));
    const leader = sorted[0]!;
    const annualRevenue = leader.trailingAnnualRevenue || leader.dailyRevenue * DAYS_PER_YEAR;
    return {
        leadingCompany: {
            name: leader.name,
            industry: leader.industry,
            humanEmployees: leader.humanEmployees,
            netWorth: leader.netWorth,
            valuation: leader.valuation,
            cash: leader.cash,
            annualRevenue,
            sharePrice: leader.sharePrice
        },
        macroCurrency
    };
}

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
    refreshBitcoinSupplyLedgerInMacro(macro, state);
    updateBitcoinAdoption(macro, state);
    updateFiatConfidence(macro, state);
    checkMonetaryStandardTransition(macro, state);
}

function policyMacroGateContext(macro: { fiatConfidence?: number }) {
    if (macro.fiatConfidence == null) return undefined;
    return { fiatConfidence: macro.fiatConfidence };
}

function resolvePoliciesForMilestoneHeadless(
    state: GameState,
    milestoneId: string,
    scenario: SingularityBatchPolicyScenario,
    simulationRng: RandomNumberGenerator,
    nowMs: number
): void {
    const macro = state.macro;
    const macroGate = policyMacroGateContext(macro);
    for (;;) {
        const questions = getPolicyQuestionsForMilestone(
            milestoneId,
            macro.policyDecisions,
            macro.policyOutcomeLedger,
            macroGate
        );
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

        const pending = getPolicyQuestionsForMilestone(
            milestoneId,
            macro.policyDecisions,
            macro.policyOutcomeLedger,
            macroGate
        );
        for (const question of pending) {
            if (macro.resolvedPolicyQuestionIds?.has(question.id)) continue;
            applyScenarioBaseProbabilityPolicy(state, macro, question, nowMs, simulationRng);
        }
        break;
    }
}

function resolvePoliciesForAchievedMilestones(
    state: GameState,
    scenario: SingularityBatchPolicyScenario,
    milestoneIds: string[],
    simulationRng: RandomNumberGenerator,
    nowMs: number
): void {
    for (const milestoneId of milestoneIds) {
        resolvePoliciesForMilestoneHeadless(state, milestoneId, scenario, simulationRng, nowMs);
    }
}

function resolvePoliciesForNewMilestones(
    state: GameState,
    scenario: SingularityBatchPolicyScenario,
    newlyAchievedIds: string[],
    simulationRng: RandomNumberGenerator,
    nowMs: number
): void {
    resolvePoliciesForAchievedMilestones(state, scenario, newlyAchievedIds, simulationRng, nowMs);
}

function executeScenario(
    scenario: SingularityBatchPolicyScenario,
    random01: () => number
): SingularityTimelineRunResult {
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
    let btcTransitionReasons: SingularityTimelineRunResult['btcTransitionReasons'] = [];
    for (let day = 0; day < SINGULARITY_TIMELINE_MAX_DAYS; day++) {
        state.currentDate = date;
        const fiatConfidenceBefore = macro.fiatConfidence;
        runHeadlessDailyMacroBitcoinSlice(state);
        if (fiatConfidenceBefore >= 50 && macro.fiatConfidence < 50) {
            resolvePoliciesForAchievedMilestones(state, scenario, [...macro.achievedMilestones], simulationRng, 0);
        }
        advanceGlobalTech(macro, date, catalog, day);
        updateGlobalAIPopulation(macro, date.getUTCFullYear());
        if (macro.achievedMilestones.length > lastSeenAchievedCount) {
            const newly = macro.achievedMilestones.slice(lastSeenAchievedCount);
            lastSeenAchievedCount = macro.achievedMilestones.length;
            resolvePoliciesForNewMilestones(state, scenario, newly, simulationRng, 0);
        }
        if (bitcoinTransitionGateDays === null && wouldTransitionToBitcoin(macro)) {
            bitcoinTransitionGateDays = day + SINGULARITY_TIMELINE_DAY_OFFSET;
            const decision = getBitcoinTransitionPathDecision(macro);
            btcTransitionPath = decision.path;
            btcTransitionReasons = decision.triggeredReasons;
        }
        if (macro.achievedMilestones.includes('singularity')) {
            return {
                singularityDays: day + SINGULARITY_TIMELINE_DAY_OFFSET,
                bitcoinTransitionGateDays,
                btcEmergencyPath: btcTransitionPath == null ? null : btcTransitionPath === 'crisis',
                btcTransitionReasons,
                endReason: 'singularity',
                achievedMilestoneDates: macro.achievedMilestoneDates ?? {},
                leadingCompany: null,
                macroCurrency: null
            };
        }
        if (macro.extinctionReached) {
            return {
                singularityDays: day + SINGULARITY_TIMELINE_DAY_OFFSET,
                bitcoinTransitionGateDays,
                btcEmergencyPath: btcTransitionPath == null ? null : btcTransitionPath === 'crisis',
                btcTransitionReasons,
                endReason: 'humanity_wipeout',
                achievedMilestoneDates: macro.achievedMilestoneDates ?? {},
                leadingCompany: null,
                macroCurrency: null
            };
        }
        date = new Date(date.getTime() + 86_400_000);
    }
    return {
        singularityDays: SINGULARITY_TIMELINE_MAX_DAYS + SINGULARITY_TIMELINE_DAY_OFFSET,
        bitcoinTransitionGateDays,
        btcEmergencyPath: btcTransitionPath == null ? null : btcTransitionPath === 'crisis',
        btcTransitionReasons,
        endReason: 'end_year',
        achievedMilestoneDates: macro.achievedMilestoneDates ?? {},
        leadingCompany: null,
        macroCurrency: null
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

/** Rotating real-world AI presets so batch reports show recognizable megacap names (matches Game Settings presets). */
const BATCH_SIM_AI_PRESETS: AiCompanyPreset[] = [
    'google',
    'meta',
    'tesla',
    'nvidia',
    'amazon',
    'strategy',
    'google',
    'meta'
];

function buildBatchSimulationGame(
    seed: number,
    scenario: SingularityBatchPolicyScenario
): {
    state: GameState;
    gameRecord: GameRecord;
} {
    const base = minimalGameState();
    const config: GameConfiguration = {
        ...base.config,
        policyScenario: scenario === 'none' ? undefined : scenario,
        maxPlayers: 8,
        aiPlayerCount: 8,
        endCondition: { type: 'any' }
    };
    const playerSlots: PlayerSlot[] = [];
    for (let i = 0; i < config.maxPlayers; i++) {
        const preset = BATCH_SIM_AI_PRESETS[i % BATCH_SIM_AI_PRESETS.length]!;
        const displayName = AI_COMPANY_PRESET_LABELS[preset];
        playerSlots.push({
            slotIndex: i,
            type: 'AI',
            name: displayName,
            difficulty: config.aiDifficulty,
            aiCompanyPreset: preset
        });
    }
    const players: PlayerRecord[] = [];
    for (let i = 0; i < config.maxPlayers; i++) {
        const preset = BATCH_SIM_AI_PRESETS[i % BATCH_SIM_AI_PRESETS.length]!;
        const displayName = AI_COMPANY_PRESET_LABELS[preset];
        players.push({ playerId: `ai-${i}`, name: displayName, isAI: true, joinedAt: 0, slotIndex: i });
    }
    const playerSetups = new Map<number, PlayerSetup>();
    const state = createInitialGameStateFromSlots(config, playerSlots, players, playerSetups);
    hydrateGameState(state);
    assignSimulationSeedToGameState(state, `batch-${seed}-${scenario}`);
    const gameRecord: GameRecord = {
        gameId: `batch-${seed}-${scenario}`,
        status: 'ACTIVE',
        players,
        gameState: state,
        createdAt: 0,
        lastUpdateAt: 0
    };
    return { state, gameRecord };
}

function executeFullSimulationScenario(
    seed: number,
    scenario: SingularityBatchPolicyScenario
): SingularityTimelineRunResult {
    const { state, gameRecord } = buildBatchSimulationGame(seed, scenario);
    const broadcastState = createSharePriceSidecar(state);
    let now = 0;
    let accumulatedDays = 0;
    let processedDays = 0;
    let bitcoinTransitionGateDays: number | null = null;
    let btcTransitionPath: BtcTransitionPath | null = null;
    let btcTransitionReasons: SingularityTimelineRunResult['btcTransitionReasons'] = [];
    while (gameRecord.status === 'ACTIVE' && processedDays < SINGULARITY_TIMELINE_MAX_DAYS) {
        const tick = advanceSimulation({
            state,
            players: gameRecord.players,
            elapsedSeconds: 1,
            accumulatedDays,
            nowMs: now,
            broadcastState
        });
        accumulatedDays = tick.accumulatedDays;
        processedDays += tick.daysProcessed;
        if (tick.gameCompleted) {
            gameRecord.status = 'COMPLETED';
            if (tick.endReason) gameRecord.endReason = tick.endReason;
            if (tick.winnerCompanyId) gameRecord.winnerCompanyId = tick.winnerCompanyId;
        }
        if (bitcoinTransitionGateDays === null && wouldTransitionToBitcoin(state.macro)) {
            bitcoinTransitionGateDays = processedDays + SINGULARITY_TIMELINE_DAY_OFFSET;
            const decision = getBitcoinTransitionPathDecision(state.macro);
            btcTransitionPath = state.macro.btcTransitionPath ?? decision.path;
            btcTransitionReasons = decision.triggeredReasons;
        }
        now += 1000;
    }
    const fallbackEndReason: SingularityTimelineRunResult['endReason'] = state.macro.singularityReached
        ? 'singularity'
        : state.macro.extinctionReached
          ? 'humanity_wipeout'
          : 'end_year';
    const { leadingCompany, macroCurrency } = leadingCompanySnapshotFromState(state);
    return {
        singularityDays: processedDays + SINGULARITY_TIMELINE_DAY_OFFSET,
        bitcoinTransitionGateDays,
        btcEmergencyPath: btcTransitionPath == null ? null : btcTransitionPath === 'crisis',
        btcTransitionReasons,
        endReason: gameRecord.endReason ?? fallbackEndReason,
        achievedMilestoneDates: state.macro.achievedMilestoneDates ?? {},
        leadingCompany,
        macroCurrency
    };
}

export function runSingularityFullSimulationScenario(
    seed: number,
    scenario: SingularityBatchPolicyScenario
): SingularityTimelineRunResult {
    const rng = seededRandom(seed);
    const originalRandom = Math.random;
    Math.random = () => rng();
    try {
        return executeFullSimulationScenario(seed, scenario);
    } finally {
        Math.random = originalRandom;
    }
}
