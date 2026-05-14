import type { RandomNumberGenerator } from 'multiplayer-framework/shared';
import type { GameState, MacroState } from '../../types';
import {
    BTC_AVAILABLE_SUPPLY,
    EXTERNAL_BTC_HOLDING_FRACTION,
    GDP_VELOCITY_AT_BTC_TRANSITION
} from '../../constants/bitcoinConstants';
import { MEDIAN_HOME_BTC_INITIAL, MEDIAN_HOME_USD_PER_REAL_ESTATE_INDEX } from '../../constants/gameConstants';
import { cancelRecurringAssetBuysForBitcoinStandard } from '../../market/recurringAssetBuyWeekly';
import { convertBondsToBitcoinForAllCompanies } from './bitcoinStandard/bondConversion';
import {
    convertCashToBitcoinForAllCompanies,
    mergePortfolioBitcoinIntoCashForAllCompanies,
    setSharePriceAtBitcoinTransitionForAllCompanies
} from './bitcoinStandard/companyConversion';
import { applyDebtPaydownAtBitcoinStandard } from './bitcoinStandard/debtPaydown';
export { applyDebtPaydownAtBitcoinStandard } from './bitcoinStandard/debtPaydown';
import { applyPrimaryEffectsForEvent, applySecondaryEffectsForEvent } from '../eventEffects';
import { queueCascadeTriggers } from '../eventCascades';
import { applyTransitionDatePlaceholder, getBitcoinStandardTriggerDate } from '../../utils/bitcoinStandardSchedule';
import { calculateEndDate } from '../../utils/dateUtils';
import {
    BTC_CRISIS_MONTHS_BEFORE_STANDARD,
    BTC_TRANSITION_DUAL_LEGAL_TENDER_ID,
    BTC_TRANSITION_DOLLAR_SUNSET_ID,
    BTC_TRANSITION_FINAL_APPROACH_ID,
    BTC_TRANSITION_HYBRID_DUAL_ANCHOR_ID,
    BTC_TRANSITION_STRATEGIC_COMMITMENT_ID,
    getBitcoinTransitionPath,
    hasBitcoinTransitionClockStarted,
    sampleGradualTransitionSegmentYears
} from '../../macro/bitcoinTransitionPath';
import { resolveBtcGradualRegimeFromPolicyLedger } from '../../macro/btcGradualRegimeFromPolicyLedger';
import { wouldTransitionToBitcoin, checkMonetaryStandardTransition } from '../../macro/indicators/monetaryTransition';
import { appendTriggeredEventToLog, activateEvent, findBlackSwanEvent, hasOccurredEvent, isEventActive } from './core';

export interface BitcoinStandardTransitionOptions {
    conversionPriceMultiplier?: number;
    rng?: () => number;
    effectRng?: RandomNumberGenerator;
}

const POST_BTC_START_DELAY_MIN_YEARS = 1;
const POST_BTC_START_DELAY_MAX_YEARS = 7;
const POST_BTC_RAMP_YEARS = 2;
const STOCK_POST_BTC_DRIFT_BAND: readonly [number, number] = [-0.002, 0.019];
const REAL_ESTATE_POST_BTC_DRIFT_BAND: readonly [number, number] = [-0.01, 0.008];
const GOLD_POST_BTC_DRIFT_BAND: readonly [number, number] = [-0.006, 0.001];

function sampleUniform(min: number, max: number, rng: () => number): number {
    const roll = Math.min(1, Math.max(0, rng()));
    return min + (max - min) * roll;
}

function sampleIntInclusive(min: number, max: number, rng: () => number): number {
    const roll = Math.min(0.999999999, Math.max(0, rng()));
    return Math.floor(roll * (max - min + 1)) + min;
}

function seedPostBtcDriftRegime(macro: MacroState, rng: () => number): void {
    macro.postBtcDriftRegime = {
        enabled: true,
        startAfterYears: sampleIntInclusive(POST_BTC_START_DELAY_MIN_YEARS, POST_BTC_START_DELAY_MAX_YEARS, rng),
        rampYears: POST_BTC_RAMP_YEARS,
        transitionYear: macro.yearsElapsed ?? 0,
        assetTargetAnnualDrift: {
            stock_index: sampleUniform(STOCK_POST_BTC_DRIFT_BAND[0], STOCK_POST_BTC_DRIFT_BAND[1], rng),
            real_estate: sampleUniform(REAL_ESTATE_POST_BTC_DRIFT_BAND[0], REAL_ESTATE_POST_BTC_DRIFT_BAND[1], rng),
            gold: sampleUniform(GOLD_POST_BTC_DRIFT_BAND[0], GOLD_POST_BTC_DRIFT_BAND[1], rng)
        }
    };
}

/**
 * Converts index asset prices from USD to BTC using the transition exchange rate.
 * Use the pre-rationing spot rate (market × optional policy multiplier), not the
 * bond-supply-capped revalued USD/BTC from bond conversion, so indices stay proportional
 * to their last USD values and charts are not crushed to the BTC floor.
 */
export function convertAssetPricesToBitcoinAtTransition(macro: MacroState, transitionUsdPerBtc: number): void {
    if (transitionUsdPerBtc <= 0) return;
    const assetPrices = macro.assetPrices;
    if (!assetPrices) {
        throw new Error(
            'Bitcoin standard transition requires macro.assetPrices when converting asset prices to Bitcoin.'
        );
    }
    const bitcoinPerDollar = 1 / transitionUsdPerBtc;
    const realEstateIndex = assetPrices.realEstate;
    const priceKeys: Array<keyof typeof assetPrices> = ['stockIndex', 'bondIndex', 'gold', 'realEstate'];
    for (const priceKey of priceKeys) {
        const priceValue = assetPrices[priceKey];
        if (typeof priceValue !== 'number' || priceValue <= 0) continue;
        assetPrices[priceKey] = priceValue * bitcoinPerDollar;
    }
    const medianHomeUsd =
        (typeof realEstateIndex === 'number' && realEstateIndex > 0 ? realEstateIndex : 400) *
        MEDIAN_HOME_USD_PER_REAL_ESTATE_INDEX;
    macro.medianHomePriceBtc = medianHomeUsd / transitionUsdPerBtc;
}

function setInitialAssetPricesFromBtcTransition(macro: MacroState): void {
    const btcPerDollar = macro.btcPerDollarAtTransition ?? 0;
    if (btcPerDollar <= 0) return;
    const p = macro.assetPrices;
    if (typeof p?.stockIndex === 'number' && p.stockIndex > 0) {
        macro.initialStockIndex = p.stockIndex / btcPerDollar;
    }
    if (typeof p?.gold === 'number' && p.gold > 0) {
        macro.initialGoldPrice = p.gold / btcPerDollar;
    }
    if (typeof p?.realEstate === 'number' && p.realEstate > 0) {
        macro.initialRealEstateIndex = p.realEstate / btcPerDollar;
    }
}

function setAssetPricesAtBtcTransition(macro: MacroState): void {
    const p = macro.assetPrices;
    if (!p) return;
    macro.assetPricesAtBtcTransition = {
        stockIndex: p.stockIndex ?? 0,
        bondIndex: p.bondIndex ?? 0,
        gold: p.gold ?? 0,
        realEstate: p.realEstate ?? 0
    };
}

function setBitcoinStandardGdpValues(macro: MacroState, effectiveBitcoinPrice: number): void {
    const globalGdp = macro.globalGdp ?? 100_000_000_000_000;
    if (effectiveBitcoinPrice <= 0) return;
    const rawGdpInBitcoin = globalGdp / effectiveBitcoinPrice;
    const circulatingSupply = macro.btcCirculatingSupply ?? BTC_AVAILABLE_SUPPLY;
    const allocableSupply = circulatingSupply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
    const cappedGdpInBitcoin = allocableSupply * GDP_VELOCITY_AT_BTC_TRANSITION;
    macro.globalGdpBtc = Math.min(rawGdpInBitcoin, cappedGdpInBitcoin);
    if (macro.velocityOfMoney == null) {
        macro.velocityOfMoney = 1.0;
    }
    if (macro.medianHomePriceBtc == null) {
        macro.medianHomePriceBtc = MEDIAN_HOME_BTC_INITIAL;
    }
}

export function triggerBitcoinStandardEvent(state: GameState, options?: BitcoinStandardTransitionOptions): void {
    if (hasOccurredEvent(state, 'bitcoin_standard')) return;
    const macro = state.macro;
    const marketBitcoinPrice = macro.assetPrices?.bitcoin;
    if (marketBitcoinPrice == null || marketBitcoinPrice <= 0 || !Number.isFinite(marketBitcoinPrice)) {
        throw new Error(
            `Bitcoin standard transition requires a valid assetPrices.bitcoin (got ${marketBitcoinPrice}). ` +
                'Ensure macro.assetPrices.bitcoin is set and positive before monetary standard can transition to bitcoin.'
        );
    }

    macro.monetaryStandard = 'bitcoin';
    macro.plannedBitcoinStandardDate = undefined;
    cancelRecurringAssetBuysForBitcoinStandard(state);
    const conversionPriceMultiplier = options?.conversionPriceMultiplier ?? 1;
    const effectiveBitcoinPrice = marketBitcoinPrice * conversionPriceMultiplier;
    const priceForRemainingFiat = convertBondsToBitcoinForAllCompanies(state, effectiveBitcoinPrice);

    convertCashToBitcoinForAllCompanies(state, priceForRemainingFiat);
    mergePortfolioBitcoinIntoCashForAllCompanies(state);
    applyDebtPaydownAtBitcoinStandard(state, effectiveBitcoinPrice);
    setBitcoinStandardGdpValues(macro, priceForRemainingFiat);

    macro.btcPerDollarAtTransition = effectiveBitcoinPrice > 0 ? 1 / effectiveBitcoinPrice : undefined;
    macro.bitcoinStandardTransitionDate = new Date(state.currentDate);
    seedPostBtcDriftRegime(macro, options?.rng ?? Math.random);

    convertAssetPricesToBitcoinAtTransition(macro, effectiveBitcoinPrice);
    setInitialAssetPricesFromBtcTransition(macro);
    setAssetPricesAtBtcTransition(macro);

    const event = findBlackSwanEvent('bitcoin_standard');
    if (!event || isEventActive(state, event.id)) return;
    const rngFn = options?.rng ?? Math.random;
    const effectRng = options?.effectRng ?? ({ next: () => rngFn() } as RandomNumberGenerator);
    const activeEvent = activateEvent(state, event, [], rngFn);
    applyPrimaryEffectsForEvent(event, state);
    applySecondaryEffectsForEvent(event, state, activeEvent, effectRng);

    if (macro.btcTransitionPath === 'crisis') {
        macro.fearIndex = Math.min(100, (macro.fearIndex ?? 0) + 12);
        macro.marketSentiment = Math.max(0, Math.min(1, (macro.marketSentiment ?? 0.5) - 0.1));
        macro.politicalStability = Math.max(0, Math.min(100, (macro.politicalStability ?? 0) - 5));
    }

    setSharePriceAtBitcoinTransitionForAllCompanies(state);

    appendTriggeredEventToLog(state, event, 'world_event');
}

function getTransitionDateDescription(state: GameState, description: string): string {
    return applyTransitionDatePlaceholder(description, getBitcoinStandardTriggerDate(state.macro));
}

/**
 * Crisis-only clock: 12-month runway to `bitcoin_standard` with penalty conversion.
 * Caller must set `macro.btcTransitionPath` and `macro.plannedBitcoinStandardDate` first.
 */
export function triggerBitcoinStandardApproachingEvent(state: GameState, rng: RandomNumberGenerator): void {
    if (hasOccurredEvent(state, 'bitcoin_standard_approaching')) return;
    const event = findBlackSwanEvent('bitcoin_standard_approaching');
    if (!event || isEventActive(state, event.id)) return;
    const activeEvent = activateEvent(state, event, [], () => rng.next());
    applyPrimaryEffectsForEvent(event, state);
    applySecondaryEffectsForEvent(event, state, activeEvent, rng);
    queueCascadeTriggers(event, state, rng);
    const logDescription = getTransitionDateDescription(state, event.description);
    appendTriggeredEventToLog(state, event, 'world_event', logDescription);
}

function queueGradualBitcoinMilestoneCascades(
    state: GameState,
    segmentYears: readonly [number, number, number, number]
): void {
    const macro = state.macro;
    macro.pendingCascades = macro.pendingCascades ?? [];
    const chain = [
        BTC_TRANSITION_DUAL_LEGAL_TENDER_ID,
        BTC_TRANSITION_DOLLAR_SUNSET_ID,
        BTC_TRANSITION_FINAL_APPROACH_ID,
        'bitcoin_standard'
    ] as const;
    let cursor = new Date(state.currentDate);
    for (let i = 0; i < 4; i++) {
        const next = calculateEndDate(cursor, { type: 'years', count: segmentYears[i] });
        if (next == null) break;
        cursor = next;
        macro.pendingCascades.push({
            eventId: chain[i],
            triggerDate: new Date(cursor)
        });
    }
    macro.plannedBitcoinStandardDate = new Date(cursor);
}

/**
 * Permanent dual-tender anchor: no dated full standard, no sunset chain; recovery must not queue `bitcoin_standard`.
 */
function triggerHybridBitcoinAnchorStart(state: GameState, rng: () => number, effectRng: RandomNumberGenerator): void {
    if (hasOccurredEvent(state, BTC_TRANSITION_HYBRID_DUAL_ANCHOR_ID)) return;
    const event = findBlackSwanEvent(BTC_TRANSITION_HYBRID_DUAL_ANCHOR_ID);
    if (!event || isEventActive(state, event.id)) return;

    const macro = state.macro;
    macro.plannedBitcoinStandardDate = undefined;
    macro.pendingCascades = macro.pendingCascades ?? [];

    if (rng() < 0.85) {
        const quantumWhen = calculateEndDate(state.currentDate, { type: 'months', count: 2 });
        if (quantumWhen != null) {
            macro.pendingCascades.push({ eventId: 'btc_quantum_proof', triggerDate: quantumWhen });
        }
    }

    const activeEvent = activateEvent(state, event, [], rng);
    applyPrimaryEffectsForEvent(event, state);
    applySecondaryEffectsForEvent(event, state, activeEvent, effectRng);
    appendTriggeredEventToLog(state, event, 'world_event', event.description);
    checkMonetaryStandardTransition(macro, state);
}

/**
 * Gradual path: strategic commitment (M0) plus 5–10 year staged cascades (M1–M3 → BS), fair conversion at cascade.
 */
function triggerGradualBitcoinTransitionStart(
    state: GameState,
    rng: () => number,
    effectRng: RandomNumberGenerator
): void {
    if (hasOccurredEvent(state, BTC_TRANSITION_STRATEGIC_COMMITMENT_ID)) return;
    const event = findBlackSwanEvent(BTC_TRANSITION_STRATEGIC_COMMITMENT_ID);
    if (!event || isEventActive(state, event.id)) return;

    const macro = state.macro;
    const segmentYears = sampleGradualTransitionSegmentYears(rng);
    queueGradualBitcoinMilestoneCascades(state, segmentYears);

    if (rng() < 0.85) {
        const quantumWhen = calculateEndDate(state.currentDate, { type: 'months', count: 2 });
        if (quantumWhen != null) {
            macro.pendingCascades.push({ eventId: 'btc_quantum_proof', triggerDate: quantumWhen });
        }
    }

    const activeEvent = activateEvent(state, event, [], rng);
    applyPrimaryEffectsForEvent(event, state);
    applySecondaryEffectsForEvent(event, state, activeEvent, effectRng);
    const logDescription = getTransitionDateDescription(state, event.description);
    appendTriggeredEventToLog(state, event, 'world_event', logDescription);
}

export function triggerBitcoinTransitionClock(state: GameState, simulationRng: RandomNumberGenerator): void {
    if (!wouldTransitionToBitcoin(state.macro)) return;
    if (hasBitcoinTransitionClockStarted(state.macro)) return;

    const macro = state.macro;
    const path = getBitcoinTransitionPath(macro);
    macro.btcTransitionPath = path;

    const floatRoll = (): number => simulationRng.next();

    if (path === 'crisis') {
        macro.btcGradualRegime = undefined;
        const planned = calculateEndDate(state.currentDate, {
            type: 'months',
            count: BTC_CRISIS_MONTHS_BEFORE_STANDARD
        });
        if (planned != null) {
            macro.plannedBitcoinStandardDate = planned;
        }
        triggerBitcoinStandardApproachingEvent(state, simulationRng);
        return;
    }

    macro.btcGradualRegime = resolveBtcGradualRegimeFromPolicyLedger(macro, floatRoll);
    if (macro.btcGradualRegime === 'hybrid_permanent') {
        triggerHybridBitcoinAnchorStart(state, floatRoll, simulationRng);
        return;
    }

    triggerGradualBitcoinTransitionStart(state, floatRoll, simulationRng);
}
