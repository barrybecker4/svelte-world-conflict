/**
 * Macro state deserialization (policy Maps, events, cascades, dates).
 */

import type {
    ActiveEvent,
    PendingCascade,
    MacroState,
    PendingPolicyQuestion,
    PolicyDecision
} from '$lib/game/types';
import { objectToMap, deserializeDate } from '$lib/game/utils/serializationUtils';
import { BTC_AVAILABLE_SUPPLY } from '$lib/game/constants/gameConstants';
import { TECH_CATEGORIES } from '$lib/game/techTree/techTree';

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
    pendingPolicyQuestions?: Array<Record<string, unknown>>;
    bootVotes?: unknown;
    techProgressMultiplier?: unknown;
    [key: string]: unknown;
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
    return activeEvents.map(
        (event: { startDate?: unknown; endDate?: unknown; [key: string]: unknown }) => ({
            ...event,
            startDate: deserializeDate(event.startDate as string | Date),
            endDate: event.endDate
                ? deserializeDate(event.endDate as string | Date)
                : null
        })
    ) as ActiveEvent[];
}

function deserializePendingCascades(pendingCascades: unknown): PendingCascade[] {
    if (!Array.isArray(pendingCascades)) return [];
    return pendingCascades.map(
        (cascade: { triggerDate?: unknown; [key: string]: unknown }) => ({
            ...cascade,
            triggerDate: deserializeDate(cascade.triggerDate as string | Date)
        })
    ) as PendingCascade[];
}

function deserializePolicyVotes(rawVotes: unknown): Map<string, { vote: 'yes' | 'no'; lobbyDollars: number }> {
    if (rawVotes && typeof rawVotes === 'object' && !(rawVotes instanceof Map)) {
        return objectToMap(
            rawVotes as Record<string, { vote: 'yes' | 'no'; lobbyDollars: number }>
        );
    }
    return new Map();
}

function deserializeOnePendingPolicyQuestion(
    raw: Record<string, unknown>
): PendingPolicyQuestion {
    const votes = deserializePolicyVotes(raw.votes);
    const deadline = deserializeDate(raw.deadline as string | Date);
    const voteDeadlineAt =
        typeof raw.voteDeadlineAt === 'number' ? raw.voteDeadlineAt : undefined;
    return { ...raw, votes, deadline, voteDeadlineAt } as PendingPolicyQuestion;
}

function deserializeMacroPolicyState(macro: SerializedMacro): {
    policyDecisions: Map<string, PolicyDecision>;
    pendingPolicyQuestions: PendingPolicyQuestion[];
    bootVotes: Set<string>;
} {
    const raw = macro || {};
    const policyDecisions: Map<string, PolicyDecision> =
        raw.policyDecisions &&
        typeof raw.policyDecisions === 'object' &&
        !(raw.policyDecisions instanceof Map)
            ? objectToMap<string, PolicyDecision>(
                  raw.policyDecisions as Record<string, PolicyDecision>
              )
            : new Map<string, PolicyDecision>();

    const pendingPolicyQuestions = Array.isArray(raw.pendingPolicyQuestions)
        ? (raw.pendingPolicyQuestions as Array<Record<string, unknown>>).map(
              deserializeOnePendingPolicyQuestion
          )
        : [];

    if (Array.isArray(raw.bootVotes)) {
        return {
            policyDecisions,
            pendingPolicyQuestions,
            bootVotes: new Set(raw.bootVotes as string[])
        };
    }
    if (raw.bootVotes instanceof Set) {
        return {
            policyDecisions,
            pendingPolicyQuestions,
            bootVotes: raw.bootVotes
        };
    }
    return {
        policyDecisions,
        pendingPolicyQuestions,
        bootVotes: new Set<string>()
    };
}

function deserializeOptionalDate(value: unknown): Date | undefined {
    if (!value) return undefined;
    return deserializeDate(value as string | Date);
}

export function deserializeMacroState(macro: SerializedMacro | null | undefined): MacroState {
    const raw = macro || {};
    const { policyDecisions, pendingPolicyQuestions, bootVotes } =
        deserializeMacroPolicyState(raw);
    const initialStockIndex =
        typeof raw.initialStockIndex === 'number' ? raw.initialStockIndex : 5000;
    const initialGoldPrice =
        typeof raw.initialGoldPrice === 'number' ? raw.initialGoldPrice : undefined;
    const initialBitcoinPrice =
        typeof raw.initialBitcoinPrice === 'number' ? raw.initialBitcoinPrice : undefined;
    const initialRealEstateIndex =
        typeof raw.initialRealEstateIndex === 'number' ? raw.initialRealEstateIndex : undefined;
    const globalGdp =
        typeof raw.globalGdp === 'number' ? raw.globalGdp : 100_000_000_000_000;
    const btcCirculatingSupply =
        typeof raw.btcCirculatingSupply === 'number'
            ? raw.btcCirculatingSupply
            : BTC_AVAILABLE_SUPPLY;
    const btcUtilizationSmoothedForMeanReversion =
        typeof raw.btcUtilizationSmoothedForMeanReversion === 'number' &&
        Number.isFinite(raw.btcUtilizationSmoothedForMeanReversion)
            ? raw.btcUtilizationSmoothedForMeanReversion
            : undefined;

    const assetPrices = raw.assetPrices && typeof raw.assetPrices === 'object' ? raw.assetPrices as Record<string, unknown> : null;
    if (assetPrices != null) {
        const btc = assetPrices.bitcoin;
        if (btc == null || typeof btc !== 'number' || btc <= 0 || !Number.isFinite(btc)) {
            throw new Error(
                `Invalid persisted state: assetPrices.bitcoin must be a positive number (got ${btc}). ` +
                    'Refusing to load state with missing or invalid Bitcoin price.'
            );
        }
    }

    const btcPriceFromAssets =
        assetPrices != null && typeof (assetPrices as { bitcoin?: number }).bitcoin === 'number'
            ? (assetPrices as { bitcoin: number }).bitcoin
            : 0;
    const btcPerDollarAtTransition =
        typeof raw.btcPerDollarAtTransition === 'number' && raw.btcPerDollarAtTransition > 0
            ? raw.btcPerDollarAtTransition
            : raw.monetaryStandard === 'bitcoin' && btcPriceFromAssets > 0
              ? 1 / btcPriceFromAssets
              : undefined;

    return {
        ...raw,
        btcPerDollarAtTransition,
        initialStockIndex,
        initialGoldPrice,
        initialBitcoinPrice,
        initialRealEstateIndex,
        activeEvents: deserializeActiveEvents(raw.activeEvents),
        pendingCascades: deserializePendingCascades(raw.pendingCascades),
        occurredEventIds: Array.isArray(raw.occurredEventIds)
            ? (raw.occurredEventIds as string[])
            : [],
        lastGdpUpdate: deserializeOptionalDate(raw.lastGdpUpdate),
        lastInflationUpdate: deserializeOptionalDate(raw.lastInflationUpdate),
        lastUnemploymentUpdate: deserializeOptionalDate(raw.lastUnemploymentUpdate),
        lastInterestRateUpdate: deserializeOptionalDate(raw.lastInterestRateUpdate),
        lastBtcSupplyDecay: deserializeOptionalDate(raw.lastBtcSupplyDecay),
        singularityEventScheduledFor: deserializeOptionalDate(
            raw.singularityEventScheduledFor
        ),
        bitcoinStandardTransitionDate: deserializeOptionalDate(
            raw.bitcoinStandardTransitionDate
        ),
        globalGdp,
        btcCirculatingSupply,
        btcUtilizationSmoothedForMeanReversion,
        policyDecisions,
        pendingPolicyQuestions,
        techProgressMultiplier: normalizeTechProgressMultiplier(
            raw.techProgressMultiplier
        ),
        bootVotes,
        achievedMilestoneDates:
            raw.achievedMilestoneDates &&
            typeof raw.achievedMilestoneDates === 'object' &&
            !Array.isArray(raw.achievedMilestoneDates)
                ? (raw.achievedMilestoneDates as Record<string, string>)
                : {},
        effectiveUnlockYears:
            raw.effectiveUnlockYears &&
            typeof raw.effectiveUnlockYears === 'object' &&
            !Array.isArray(raw.effectiveUnlockYears)
                ? (raw.effectiveUnlockYears as Record<string, number>)
                : undefined
    } as MacroState;
}
