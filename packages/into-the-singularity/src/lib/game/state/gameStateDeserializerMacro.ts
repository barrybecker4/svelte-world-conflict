/**
 * Macro state deserialization (policy Maps, events, cascades, dates).
 */

import type { ActiveEvent, PendingCascade, MacroState, PolicyDecision } from '#lib/game/types.js';
import { deserializeDate } from '#lib/game/utils/serializationUtils.js';
import { BTC_AVAILABLE_SUPPLY } from '#lib/game/constants/gameConstants.js';
import { TECH_CATEGORIES } from '#lib/game/techTree/techTree.js';
import {
    readOptionalNumber,
    readOptionalNumberOrUndefined,
    deserializeOptionalDate,
    readOptionalRecordString,
    validateAssetPricesBitcoin
} from '#lib/game/state/deserializerHelpers.js';
import {
    DEFAULT_BITCOIN_INITIAL_ANNUAL_VOLATILITY,
    DEFAULT_BITCOIN_VOLATILITY_ADOPTION_REDUCTION
} from '#lib/game/constants/config/defaultGameConfig.js';
import { deserializeMacroPolicyState } from '#lib/game/state/macroPolicyDeserializer.js';
import { mergePolicyOutcomeLedger, migrateRenamedPolicyQuestionIds } from '#lib/game/policy/policyOutcomeLedger.js';
import { normalizeMacroWholeUnitFields } from '#lib/game/utils/moneyRounding.js';

function normalizePostBtcDriftRegime(raw: unknown): MacroState['postBtcDriftRegime'] {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
        return {
            enabled: false,
            startAfterYears: 0,
            rampYears: 2,
            transitionYear: 0,
            assetTargetAnnualDrift: {}
        };
    }

    const entry = raw as Record<string, unknown>;
    const driftInput =
        entry.assetTargetAnnualDrift && typeof entry.assetTargetAnnualDrift === 'object'
            ? (entry.assetTargetAnnualDrift as Record<string, unknown>)
            : {};
    const assetTargetAnnualDrift: Record<string, number> = {};
    for (const [asset, value] of Object.entries(driftInput)) {
        if (typeof value === 'number' && Number.isFinite(value)) {
            assetTargetAnnualDrift[asset] = value;
        }
    }

    const startAfterYears =
        typeof entry.startAfterYears === 'number' && Number.isFinite(entry.startAfterYears) ? entry.startAfterYears : 0;
    const rampYears = typeof entry.rampYears === 'number' && Number.isFinite(entry.rampYears) ? entry.rampYears : 2;
    const transitionYear =
        typeof entry.transitionYear === 'number' && Number.isFinite(entry.transitionYear) ? entry.transitionYear : 0;

    return {
        enabled: entry.enabled === true,
        startAfterYears: Math.max(0, startAfterYears),
        rampYears: Math.max(0, rampYears),
        transitionYear,
        assetTargetAnnualDrift
    };
}

export interface SerializedMacro {
    initialStockIndex?: number;
    activeEvents?: unknown;
    pendingCascades?: unknown;
    occurredEventIds?: unknown;
    lastGdpUpdate?: unknown;
    lastInflationUpdate?: unknown;
    lastUnemploymentUpdate?: unknown;
    lastInterestRateUpdate?: unknown;
    lastBtcSupplyDecay?: unknown;
    singularityEventScheduledFor?: unknown;
    globalGdp?: number;
    btcCirculatingSupply?: number;
    policyDecisions?: Record<string, PolicyDecision> | Map<string, PolicyDecision>;
    resolvedPolicyQuestionIds?: unknown;
    pendingPolicyQuestions?: Array<Record<string, unknown>>;
    bootVotes?: unknown;
    techProgressMultiplier?: unknown;
    [key: string]: unknown;
}

function normalizeTechProgressEventFactors(raw: unknown): Record<string, number> | undefined {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
    const out: Record<string, number> = {};
    for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
        if (typeof value === 'number' && Number.isFinite(value)) {
            out[key] = value;
        }
    }
    return Object.keys(out).length > 0 ? out : undefined;
}

function normalizeTechProgressMultiplier(raw: unknown): Record<string, number> {
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
        const record = raw as Record<string, number>;
        const result: Record<string, number> = {};
        for (const category of TECH_CATEGORIES) {
            result[category] = typeof record[category] === 'number' ? record[category] : 1.0;
        }
        return result;
    }
    const global = typeof raw === 'number' ? raw : 1.0;
    return Object.fromEntries(TECH_CATEGORIES.map(category => [category, global]));
}

function deserializeActiveEvents(activeEvents: unknown): ActiveEvent[] {
    if (!Array.isArray(activeEvents)) return [];
    return activeEvents.map((event: { startDate?: unknown; endDate?: unknown; [key: string]: unknown }) => ({
        ...event,
        startDate: deserializeDate(event.startDate as string | Date),
        endDate: event.endDate ? deserializeDate(event.endDate as string | Date) : null
    })) as ActiveEvent[];
}

function deserializePendingCascades(pendingCascades: unknown): PendingCascade[] {
    if (!Array.isArray(pendingCascades)) return [];
    return pendingCascades.map((cascade: { triggerDate?: unknown; [key: string]: unknown }) => ({
        ...cascade,
        triggerDate: deserializeDate(cascade.triggerDate as string | Date)
    })) as PendingCascade[];
}

function resolveBtcPerDollarAtTransition(raw: SerializedMacro, btcPriceFromAssets: number): number | undefined {
    const explicit =
        typeof raw.btcPerDollarAtTransition === 'number' && raw.btcPerDollarAtTransition > 0
            ? raw.btcPerDollarAtTransition
            : undefined;
    return (
        explicit ?? (raw.monetaryStandard === 'bitcoin' && btcPriceFromAssets > 0 ? 1 / btcPriceFromAssets : undefined)
    );
}

function mergeResolvedPolicyQuestionIds(rawIds: unknown, policyDecisions: Map<string, PolicyDecision>): Set<string> {
    const resolved = new Set<string>(Array.isArray(rawIds) ? (rawIds as string[]) : []);
    for (const id of policyDecisions.keys()) {
        resolved.add(id);
    }
    return resolved;
}

export function deserializeMacroState(macro: SerializedMacro | null | undefined): MacroState {
    const raw = macro || {};
    const { policyDecisions, pendingPolicyQuestions, bootVotes } = deserializeMacroPolicyState(raw);
    const policyOutcomeLedger = mergePolicyOutcomeLedger(raw.policyOutcomeLedger, policyDecisions);

    const initialStockIndex = readOptionalNumber(raw, 'initialStockIndex', 5000);
    const initialGoldPrice = readOptionalNumberOrUndefined(raw, 'initialGoldPrice');
    const initialBitcoinPrice = readOptionalNumberOrUndefined(raw, 'initialBitcoinPrice');
    const initialRealEstateIndex = readOptionalNumberOrUndefined(raw, 'initialRealEstateIndex');
    const globalGdp = readOptionalNumber(raw, 'globalGdp', 100_000_000_000_000);
    const btcCirculatingSupply = readOptionalNumber(raw, 'btcCirculatingSupply', BTC_AVAILABLE_SUPPLY);
    const assetPrices =
        raw.assetPrices && typeof raw.assetPrices === 'object' ? (raw.assetPrices as Record<string, unknown>) : null;
    const btcPriceFromAssets = validateAssetPricesBitcoin(assetPrices);
    const btcUtilizationSmoothedForMeanReversion = readOptionalNumberOrUndefined(
        raw,
        'btcUtilizationSmoothedForMeanReversion'
    );
    const btcFlowPremiumAnnual = readOptionalNumberOrUndefined(raw, 'btcFlowPremiumAnnual');

    const btcPerDollarAtTransition = resolveBtcPerDollarAtTransition(raw, btcPriceFromAssets);

    const occurredEventIds = Array.isArray(raw.occurredEventIds) ? (raw.occurredEventIds as string[]) : [];

    const resolvedPolicyQuestionIds = mergeResolvedPolicyQuestionIds(raw.resolvedPolicyQuestionIds, policyDecisions);
    migrateRenamedPolicyQuestionIds({
        policyDecisions,
        policyOutcomeLedger,
        resolvedPolicyQuestionIds,
        pendingPolicyQuestions
    });

    const rawSansLegacy = { ...(raw as Record<string, unknown>) };
    delete rawSansLegacy.effectiveUnlockYears;
    delete rawSansLegacy.aggregateHumanityTechAcceleration;
    delete rawSansLegacy.aggregateHumanityOpenResearch;

    const macroState = {
        ...rawSansLegacy,
        btcPerDollarAtTransition,
        initialStockIndex,
        initialGoldPrice,
        initialBitcoinPrice,
        bitcoinAnnualVolatilityBase: readOptionalNumber(
            rawSansLegacy,
            'bitcoinAnnualVolatilityBase',
            DEFAULT_BITCOIN_INITIAL_ANNUAL_VOLATILITY
        ),
        bitcoinVolatilityAdoptionReduction: readOptionalNumber(
            rawSansLegacy,
            'bitcoinVolatilityAdoptionReduction',
            DEFAULT_BITCOIN_VOLATILITY_ADOPTION_REDUCTION
        ),
        initialRealEstateIndex,
        activeEvents: deserializeActiveEvents(raw.activeEvents),
        pendingCascades: deserializePendingCascades(raw.pendingCascades),
        occurredEventIds,
        lastGdpUpdate: deserializeOptionalDate(raw.lastGdpUpdate),
        lastInflationUpdate: deserializeOptionalDate(raw.lastInflationUpdate),
        lastUnemploymentUpdate: deserializeOptionalDate(raw.lastUnemploymentUpdate),
        lastInterestRateUpdate: deserializeOptionalDate(raw.lastInterestRateUpdate),
        lastBtcSupplyDecay: deserializeOptionalDate(raw.lastBtcSupplyDecay),
        singularityEventScheduledFor: deserializeOptionalDate(raw.singularityEventScheduledFor),
        bitcoinStandardTransitionDate: deserializeOptionalDate(raw.bitcoinStandardTransitionDate),
        globalGdp,
        btcCirculatingSupply,
        btcUtilizationSmoothedForMeanReversion,
        btcFlowPremiumAnnual,
        policyDecisions,
        policyOutcomeLedger,
        resolvedPolicyQuestionIds,
        pendingPolicyQuestions,
        techProgressMultiplier: normalizeTechProgressMultiplier(raw.techProgressMultiplier),
        globalTechProgressPolicyMultiplier: readOptionalNumber(raw, 'globalTechProgressPolicyMultiplier', 1),
        techProgressEventFactors: normalizeTechProgressEventFactors(raw.techProgressEventFactors),
        postBtcDriftRegime: normalizePostBtcDriftRegime(raw.postBtcDriftRegime),
        bootVotes,
        achievedMilestoneDates: readOptionalRecordString(raw, 'achievedMilestoneDates')
    } as MacroState;
    normalizeMacroWholeUnitFields(macroState);
    return macroState;
}
