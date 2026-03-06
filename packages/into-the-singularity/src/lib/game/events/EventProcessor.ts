// Event Processor - Handles black swan event triggering and effects

import type { GameState, ActiveEvent, PendingCascade, BlackSwanEvent } from '../types';
import { BLACK_SWAN_EVENTS, getAvailableEvents, getBlockerEventIds, prerequisiteMet } from './eventCatalog';
import { calculateEndDate, daysBetween } from '../utils/dateUtils';
import {
    DAYS_PER_YEAR,
    BLACK_SWAN_GRACE_PERIOD_DAYS,
    MAX_OCCURRED_EVENT_IDS,
    GOVERNMENT_BTC_RESERVE_FRACTION,
    MEDIAN_HOME_BTC_INITIAL,
    MEDIAN_HOME_USD_PER_REAL_ESTATE_INDEX
} from '../constants/gameConstants';
import { BTC_AVAILABLE_SUPPLY, EXTERNAL_BTC_HOLDING_FRACTION, GDP_VELOCITY_AT_BTC_TRANSITION } from '../constants/bitcoinConstants';
import { appendEvent } from '../utils/eventLogUtils';
import { v4 as uuidv4 } from 'uuid';
import { applyPrimaryEffectsForEvent, applySecondaryEffectsForEvent } from './eventEffects';
import { getBtcSupplyInfo } from '../market/bitcoin';
import { calculatePortfolioValue } from '../market/investments';
import { calculateValuation } from '../company/formulas';
import { queueCascadeTriggers } from './eventCascades';

/** When Bitcoin standard is reached via cascade (six months after approaching), remaining fiat is converted at this multiple of current price (2 = half the BTC). */
const BITCOIN_STANDARD_PENALTY_CONVERSION_MULTIPLIER = 2;

/** Trim occurredEventIds to cap; preserves blocker IDs needed for event logic. */
function pruneOccurredEventIds(occurredEventIds: string[]): void {
    if (occurredEventIds.length <= MAX_OCCURRED_EVENT_IDS) return;
    const blockers = getBlockerEventIds();
    const blockerSet = new Set(occurredEventIds.filter(id => blockers.has(id)));
    const recent = occurredEventIds.slice(-MAX_OCCURRED_EVENT_IDS);
    const merged = [...new Set([...blockerSet, ...recent])];
    occurredEventIds.length = 0;
    occurredEventIds.push(...merged);
}

function isPastGracePeriod(state: GameState): boolean {
    const daysSinceStart = daysBetween(state.config.startDate, state.currentDate);
    return daysSinceStart >= BLACK_SWAN_GRACE_PERIOD_DAYS;
}

function getAvailableEventsForYear(state: GameState): BlackSwanEvent[] {
    const gameYear = state.currentDate.getFullYear();
    const context = {
        achievedMilestones: state.macro.achievedMilestones,
        unemploymentRate: state.macro.unemploymentRate,
        inflationRate: state.macro.inflationRate,
        debtToGdp: state.macro.debtToGdp,
        occurredEventIds: state.macro.occurredEventIds ?? []
    };
    return getAvailableEvents(context, gameYear);
}

function rollAndTriggerEvents(
    availableEvents: BlackSwanEvent[],
    state: GameState,
    triggeredEvents: ActiveEvent[]
): void {
    for (const event of availableEvents) {
        if (state.macro.activeEvents.some(active => active.id === event.id)) continue;
        const adjustedProbability = event.baseProbability * state.config.blackSwanMultiplier;
        const dailyProbability = adjustedProbability / DAYS_PER_YEAR;
        if (Math.random() >= dailyProbability) continue;

        const activeEvent = triggerEvent(event, state);
        triggeredEvents.push(activeEvent);
        applyPrimaryEffectsForEvent(event, state);
        applySecondaryEffectsForEvent(event, state, activeEvent);
        queueCascadeTriggers(event, state);
    }
}

/**
 * Process black swan events for a single day
 * Returns list of newly triggered events.
 * No new event rolls during the grace period after game start; cascades and cleanup still run.
 */
export function processBlackSwanEvents(state: GameState): ActiveEvent[] {
    const triggeredEvents: ActiveEvent[] = [];
    if (!isPastGracePeriod(state)) {
        checkPendingCascades(state);
        cleanupExpiredEvents(state);
        return triggeredEvents;
    }
    const availableEvents = getAvailableEventsForYear(state);
    rollAndTriggerEvents(availableEvents, state, triggeredEvents);
    checkPendingCascades(state);
    cleanupExpiredEvents(state);
    return triggeredEvents;
}

function triggerEvent(event: BlackSwanEvent, state: GameState): ActiveEvent {
    const endDate = calculateEndDate(state.currentDate, event.duration);

    const activeEvent: ActiveEvent = {
        id: event.id,
        name: event.name,
        description: event.description,
        startDate: new Date(state.currentDate),
        endDate,
        severity: event.severity,
        appliedEffects: [...event.primaryEffects],
        isGood: event.isGood ?? false
    };

    state.macro.activeEvents.push(activeEvent);

    if (!state.macro.occurredEventIds) {
        state.macro.occurredEventIds = [];
    }
    state.macro.occurredEventIds.push(event.id);
    pruneOccurredEventIds(state.macro.occurredEventIds);

    return activeEvent;
}

/**
 * Check for pending cascade events that should trigger.
 * Cascades also respect the grace period - no events (including cascades) fire in the first month.
 * Cascade target is only fired if its prerequisites and blockedByEvents are satisfied.
 */
function checkPendingCascades(state: GameState): void {
    const daysSinceStart = daysBetween(state.config.startDate, state.currentDate);
    if (daysSinceStart < BLACK_SWAN_GRACE_PERIOD_DAYS) return;

    const now = state.currentDate;
    const toTrigger: PendingCascade[] = [];

    for (const cascade of state.macro.pendingCascades) {
        if (cascade.triggerDate <= now) toTrigger.push(cascade);
    }

    state.macro.pendingCascades = state.macro.pendingCascades.filter(
        c => !toTrigger.some(t => t.eventId === c.eventId && t.triggerDate.getTime() === c.triggerDate.getTime())
    );

    const occurredEventIds = state.macro.occurredEventIds ?? [];
    const macro = {
        achievedMilestones: state.macro.achievedMilestones,
        unemploymentRate: state.macro.unemploymentRate,
        inflationRate: state.macro.inflationRate,
        debtToGdp: state.macro.debtToGdp
    };

    for (const cascade of toTrigger) {
        const event = BLACK_SWAN_EVENTS.find(e => e.id === cascade.eventId);
        if (!event || state.macro.activeEvents.some(e => e.id === event.id)) continue;

        const prereqsOk = !event.prerequisites || event.prerequisites.every(p => prerequisiteMet(p, macro));
        const notBlocked =
            !event.blockedByEvents || !event.blockedByEvents.some(id => occurredEventIds.includes(id));
        if (!prereqsOk || !notBlocked) continue;

        if (cascade.eventId === 'bitcoin_standard') {
            triggerBitcoinStandardEvent(state, {
                conversionPriceMultiplier: BITCOIN_STANDARD_PENALTY_CONVERSION_MULTIPLIER
            });
            continue;
        }

        const activeEvent = triggerEvent(event, state);
        const logType = event.id === 'singularity' ? 'world_event' : 'black_swan';
        appendEvent(state, {
            id: uuidv4(),
            type: logType,
            timestamp: new Date(state.currentDate),
            title: event.name,
            description: event.description,
            severity: event.severity,
            isGood: event.isGood ?? false,
            data: { eventId: event.id }
        });
        applyPrimaryEffectsForEvent(event, state);
        applySecondaryEffectsForEvent(event, state, activeEvent);
        queueCascadeTriggers(event, state);
        if (event.id === 'singularity') {
            state.macro.singularityReached = true;
        }
    }
}

/**
 * When the game transitions to Bitcoin standard, convert all companies' bond holdings to
 * Bitcoin at market price: sell bonds for cash, then buy Bitcoin with that cash (no fees).
 */
function getCompaniesMap(state: GameState): Map<string, import('../types').Company> {
    if (state.companies instanceof Map) return state.companies;
    const record = (state.companies as Record<string, import('../types').Company>) || {};
    const entries = Object.entries(record);
    return new Map(entries);
}

/**
 * Convert all companies' bond holdings to Bitcoin at transition to Bitcoin standard.
 * Uses effectiveBtcPrice for dollar-to-BTC conversion (e.g. penalty rate when forced). Total BTC
 * allocated is capped at allocable supply; if bond value would exceed that, we allocate proportionally.
 * Returns the price to use for subsequent fiat-to-BTC conversions (revalued price if capped, else effectiveBtcPrice).
 */
function convertBondsToBitcoinForAllCompanies(
    state: GameState,
    effectiveBtcPrice: number
): number {
    const companies = getCompaniesMap(state);
    const macro = state.macro;
    const bondPrice = macro.assetPrices?.bondIndex ?? 0;
    if (bondPrice <= 0 || effectiveBtcPrice <= 0) return effectiveBtcPrice;

    const { maxGameHoldings, totalHeld } = getBtcSupplyInfo(macro, companies);
    const availableForConversion = Math.max(0, maxGameHoldings - totalHeld);

    const entries: { company: import('../types').Company; bondDollars: number }[] = [];
    let totalBondDollars = 0;
    for (const company of companies.values()) {
        if (company.status !== 'active') continue;
        if (!company.portfolio || typeof company.portfolio !== 'object') continue;
        const bondQty = company.portfolio.bond_index ?? 0;
        if (bondQty <= 0) continue;
        const dollarsFromBonds = bondQty * bondPrice;
        entries.push({ company, bondDollars: dollarsFromBonds });
        totalBondDollars += dollarsFromBonds;
    }
    if (totalBondDollars <= 0) return effectiveBtcPrice;

    const totalBtcAtEffectivePrice = totalBondDollars / effectiveBtcPrice;

    if (totalBtcAtEffectivePrice <= availableForConversion) {
        for (const { company, bondDollars } of entries) {
            company.portfolio!.bond_index = 0;
            company.cash += bondDollars;
            const btcToAdd = bondDollars / effectiveBtcPrice;
            company.portfolio!.bitcoin = (company.portfolio!.bitcoin ?? 0) + btcToAdd;
            company.cash -= bondDollars;
        }
        return effectiveBtcPrice;
    }

    if (availableForConversion <= 0) {
        for (const { company, bondDollars } of entries) {
            company.portfolio!.bond_index = 0;
            company.cash += bondDollars;
        }
        return effectiveBtcPrice;
    }

    const revaluedPrice = totalBondDollars / availableForConversion;
    for (const { company, bondDollars } of entries) {
        company.portfolio!.bond_index = 0;
        const btcShare = availableForConversion * (bondDollars / totalBondDollars);
        company.portfolio!.bitcoin = (company.portfolio!.bitcoin ?? 0) + btcShare;
    }
    macro.assetPrices!.bitcoin = revaluedPrice;
    return revaluedPrice;
}

/**
 * At Bitcoin standard transition: add each company's portfolio.bitcoin to cash (both already in BTC)
 * and zero portfolio.bitcoin. Call after convertCashToBtcForAllCompanies so cash is already in BTC;
 * portfolio BTC is left as-is (not converted at penalty rate).
 */
function mergePortfolioBitcoinIntoCashForAllCompanies(state: GameState): void {
    const companies = getCompaniesMap(state);
    for (const company of companies.values()) {
        if (!company.portfolio || typeof company.portfolio !== 'object') continue;
        const btc = company.portfolio.bitcoin ?? 0;
        if (btc <= 0) continue;
        company.cash += btc;
        company.portfolio.bitcoin = 0;
    }
}

/**
 * At Bitcoin standard transition: convert each company's cash, debt, credit, revenue, costs,
 * and other numeraire-denominated fields from fiat to BTC using effectiveBtcPrice (e.g. penalty rate).
 * Call after mergePortfolioBitcoinIntoCashForAllCompanies.
 */
function convertCashToBtcForAllCompanies(state: GameState, effectiveBtcPrice: number): void {
    const companies = getCompaniesMap(state);
    const macro = state.macro;
    if (effectiveBtcPrice <= 0) return;

    for (const company of companies.values()) {
        company.cash = company.cash / effectiveBtcPrice;
        if (company.totalDebt != null && company.totalDebt > 0) {
            company.totalDebt = company.totalDebt / effectiveBtcPrice;
        }
        if (company.creditUsed != null && company.creditUsed > 0) {
            company.creditUsed = company.creditUsed / effectiveBtcPrice;
        }
        if (company.creditLine != null && company.creditLine > 0) {
            company.creditLine = company.creditLine / effectiveBtcPrice;
        }
        if (company.valuation != null) {
            company.valuation = company.valuation / effectiveBtcPrice;
        }
        if (company.valuationAtStartOfYear != null) {
            company.valuationAtStartOfYear = company.valuationAtStartOfYear / effectiveBtcPrice;
        }
        if (company.trailingAnnualRevenue != null && company.trailingAnnualRevenue > 0) {
            company.trailingAnnualRevenue = company.trailingAnnualRevenue / effectiveBtcPrice;
        }
        if (company.weeklyRevenue != null && company.weeklyRevenue > 0) {
            company.weeklyRevenue = company.weeklyRevenue / effectiveBtcPrice;
        }
        if (company.weeklyBudgetRemaining != null && company.weeklyBudgetRemaining > 0) {
            company.weeklyBudgetRemaining = company.weeklyBudgetRemaining / effectiveBtcPrice;
        }
        if (company.dailyRevenue != null && company.dailyRevenue !== 0) {
            company.dailyRevenue = company.dailyRevenue / effectiveBtcPrice;
        }
        if (company.dailyCosts && typeof company.dailyCosts === 'object') {
            const c = company.dailyCosts;
            c.payroll = c.payroll / effectiveBtcPrice;
            c.aiServices = c.aiServices / effectiveBtcPrice;
            c.infrastructure = c.infrastructure / effectiveBtcPrice;
            c.debtService = c.debtService / effectiveBtcPrice;
            c.rdSpend = c.rdSpend / effectiveBtcPrice;
            c.marketingSpend = c.marketingSpend / effectiveBtcPrice;
            c.total = c.total / effectiveBtcPrice;
        }
        if (company.sharesOutstanding != null && company.sharesOutstanding > 0) {
            company.sharePrice = company.valuation / company.sharesOutstanding;
        }
        if (
            company.techState?.cumulativeRDSpend != null &&
            company.techState.cumulativeRDSpend > 0
        ) {
            company.techState.cumulativeRDSpend =
                company.techState.cumulativeRDSpend / effectiveBtcPrice;
        }
        const portfolioValue = company.portfolio
            ? calculatePortfolioValue(company.portfolio, macro, companies)
            : 0;
        company.netWorth =
            company.cash +
            company.valuation +
            portfolioValue / effectiveBtcPrice -
            (company.totalDebt ?? 0);
    }
}

/**
 * At Bitcoin standard transition: governments use a synthetic BTC reserve (fraction of allocable supply)
 * to perform a one-time partial paydown of sovereign debt. Uses effectiveBtcPrice for debt-to-BTC conversion.
 */
function applyDebtPaydownAtBitcoinStandard(
    state: GameState,
    effectiveBtcPrice: number
): void {
    const macro = state.macro;
    const globalGdp = macro.globalGdp ?? 100_000_000_000_000;
    if (effectiveBtcPrice <= 0 || globalGdp <= 0) return;

    const companies = getCompaniesMap(state);
    const { maxGameHoldings } = getBtcSupplyInfo(macro, companies);
    const governmentReserveBtc = maxGameHoldings * GOVERNMENT_BTC_RESERVE_FRACTION;

    const debtInBtc = (macro.debtToGdp * globalGdp) / effectiveBtcPrice;
    const btcUsedForPaydown = Math.min(governmentReserveBtc, debtInBtc);
    const debtReduction = btcUsedForPaydown * effectiveBtcPrice;
    const previousDebtToGdp = macro.debtToGdp;
    macro.debtToGdp = Math.max(0, macro.debtToGdp - debtReduction / globalGdp);

    if (previousDebtToGdp !== macro.debtToGdp) {
        const prevPct = Math.round(previousDebtToGdp * 100);
        const newPct = Math.round(macro.debtToGdp * 100);
        appendEvent(state, {
            id: uuidv4(),
            type: 'world_event',
            timestamp: new Date(state.currentDate),
            title: 'Debt paydown',
            description: `Governments used Bitcoin reserves to pay down debt; debt-to-GDP fell from ${prevPct}% to ${newPct}%.`,
            severity: 2,
            isGood: true,
            data: { debtPaydown: true }
        });
    }
}

/**
 * At Bitcoin standard transition: set each company's share-price baseline and current
 * valuation/share price to the post-transition equilibrium (valuation from Bitcoin formula / shares).
 * Aligning current price with the baseline avoids the stock price warning firing immediately
 * after transition when the converted fiat price is lower than the formula-derived price.
 */
function setSharePriceAtBtcTransitionForAllCompanies(state: GameState): void {
    const macro = state.macro;
    const companies = getCompaniesMap(state);
    for (const company of companies.values()) {
        if (company.status !== 'active') continue;
        const shares = company.sharesOutstanding ?? 0;
        if (shares <= 0) continue;
        const newValuation = calculateValuation(company, macro);
        if (newValuation > 0) {
            const newSharePrice = newValuation / shares;
            company.sharePriceAtBtcTransition = newSharePrice;
            company.valuation = newValuation;
            company.valuationAtStartOfYear = newValuation;
            company.sharePrice = newSharePrice;
            const portfolioValue = calculatePortfolioValue(company.portfolio, macro, companies);
            company.netWorth =
                company.cash + newValuation + portfolioValue - (company.totalDebt ?? 0);
        } else if (Number.isFinite(company.sharePrice) && company.sharePrice > 0) {
            company.sharePriceAtBtcTransition = company.sharePrice;
        }
    }
}

/**
 * At Bitcoin standard transition: convert asset prices (stock index, bonds, gold, real estate) from
 * dollars to BTC once. Thereafter they evolve in BTC. Bitcoin is the numeraire and not converted.
 * Uses marketBtcPrice for median home so it reflects true BTC purchasing power; effectiveBtcPrice
 * (which can be distorted by bond conversion) is used for asset price conversion.
 */
function convertAssetPricesToBtcAtTransition(
    macro: import('../types').MacroState,
    effectiveBtcPrice: number,
    marketBtcPrice: number
): void {
    if (effectiveBtcPrice <= 0) return;
    const btcPerDollar = 1 / effectiveBtcPrice;
    const realEstateIndex = macro.assetPrices?.realEstate;
    const keys: (keyof typeof macro.assetPrices)[] = ['stockIndex', 'bondIndex', 'gold', 'realEstate'];
    for (const key of keys) {
        const val = macro.assetPrices[key];
        if (typeof val === 'number' && val > 0) {
            macro.assetPrices[key] = val * btcPerDollar;
        }
    }
    const medianHomeUsd =
        (typeof realEstateIndex === 'number' && realEstateIndex > 0 ? realEstateIndex : 400) *
        MEDIAN_HOME_USD_PER_REAL_ESTATE_INDEX;
    macro.medianHomePriceBtc =
        marketBtcPrice > 0 ? medianHomeUsd / marketBtcPrice : MEDIAN_HOME_BTC_INITIAL;
}

/**
 * Set BTC-numeraire GDP and velocity at transition. Uses effectiveBtcPrice for GDP conversion.
 */
function setGdpBtcAtBitcoinStandardTransition(
    macro: import('../types').MacroState,
    effectiveBtcPrice: number
): void {
    const globalGdp = macro.globalGdp ?? 100_000_000_000_000;
    if (effectiveBtcPrice <= 0) return;
    const rawGdpBtc = globalGdp / effectiveBtcPrice;
    const supply = macro.btcCirculatingSupply ?? BTC_AVAILABLE_SUPPLY;
    const allocableSupply = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
    const supplyCappedGdpBtc = allocableSupply * GDP_VELOCITY_AT_BTC_TRANSITION;
    macro.globalGdpBtc = Math.min(rawGdpBtc, supplyCappedGdpBtc);
    if (macro.velocityOfMoney == null) macro.velocityOfMoney = 1.0;
    if (macro.medianHomePriceBtc == null) macro.medianHomePriceBtc = MEDIAN_HOME_BTC_INITIAL;
}

const TRANSITION_DATE_PLACEHOLDER = '{TRANSITION_DATE}';

function formatTransitionDate(triggerDate: Date): string {
    return triggerDate.toLocaleDateString('en-US', {
        month: 'long',
        day: 'numeric',
        year: 'numeric'
    });
}

/**
 * Trigger the bitcoin_standard_approaching event when adoption/confidence first cross the Bitcoin
 * standard threshold. Schedules bitcoin_standard for six months later via cascade. Called from GameLoop.
 */
export function triggerBitcoinStandardApproachingEvent(state: GameState): void {
    const event = BLACK_SWAN_EVENTS.find(e => e.id === 'bitcoin_standard_approaching');
    if (!event) return;
    if (state.macro.activeEvents.some(e => e.id === 'bitcoin_standard_approaching')) return;

    const macro = state.macro;
    if (!macro.occurredEventIds) macro.occurredEventIds = [];
    macro.occurredEventIds.push('bitcoin_standard_approaching');
    pruneOccurredEventIds(macro.occurredEventIds);

    const activeEvent: ActiveEvent = {
        id: event.id,
        name: event.name,
        description: event.description,
        startDate: new Date(state.currentDate),
        endDate: null,
        severity: event.severity,
        appliedEffects: [],
        isGood: event.isGood ?? false
    };
    macro.activeEvents.push(activeEvent);

    queueCascadeTriggers(event, state);

    let logDescription = event.description;
    if (logDescription.includes(TRANSITION_DATE_PLACEHOLDER)) {
        const btcCascade = macro.pendingCascades?.find((c) => c.eventId === 'bitcoin_standard');
        const triggerDate =
            btcCascade?.triggerDate != null
                ? btcCascade.triggerDate instanceof Date
                    ? btcCascade.triggerDate
                    : new Date(btcCascade.triggerDate as string)
                : null;
        const formatted =
            triggerDate != null && !isNaN(triggerDate.getTime())
                ? formatTransitionDate(triggerDate)
                : null;
        logDescription = formatted
            ? logDescription.replace(TRANSITION_DATE_PLACEHOLDER, formatted)
            : logDescription.replace(` on ${TRANSITION_DATE_PLACEHOLDER}`, '.');
    }

    appendEvent(state, {
        id: uuidv4(),
        type: 'world_event',
        timestamp: new Date(state.currentDate),
        title: event.name,
        description: logDescription,
        severity: event.severity,
        isGood: event.isGood ?? false,
        data: { eventId: 'bitcoin_standard_approaching' }
    });
}

export interface BitcoinStandardTransitionOptions {
    conversionPriceMultiplier?: number;
}

/**
 * Trigger the bitcoin_standard event when the game transitions to Bitcoin standard.
 * Called from cascade (six months after bitcoin_standard_approaching) or tests. Sets monetaryStandard,
 * converts all companies' fiat to BTC (using effective price = market * conversionPriceMultiplier).
 * @throws if macro.assetPrices.bitcoin is missing or <= 0 (indicates a logic bug; fail fast).
 */
export function triggerBitcoinStandardEvent(
    state: GameState,
    options?: BitcoinStandardTransitionOptions
): void {
    const macro = state.macro;
    const btcPrice = macro.assetPrices?.bitcoin;
    if (btcPrice == null || btcPrice <= 0 || !Number.isFinite(btcPrice)) {
        throw new Error(
            `Bitcoin standard transition requires a valid assetPrices.bitcoin (got ${btcPrice}). ` +
                'Ensure macro.assetPrices.bitcoin is set and positive before monetary standard can transition to bitcoin.'
        );
    }
    macro.monetaryStandard = 'bitcoin';
    const multiplier = options?.conversionPriceMultiplier ?? 1;
    const effectiveBtcPrice = btcPrice * multiplier;

    const priceForRest = convertBondsToBitcoinForAllCompanies(state, effectiveBtcPrice);
    convertCashToBtcForAllCompanies(state, priceForRest);
    mergePortfolioBitcoinIntoCashForAllCompanies(state);
    applyDebtPaydownAtBitcoinStandard(state, priceForRest);
    setGdpBtcAtBitcoinStandardTransition(macro, priceForRest);
    macro.btcPerDollarAtTransition = priceForRest > 0 ? 1 / priceForRest : undefined;
    macro.bitcoinStandardTransitionDate = new Date(state.currentDate);
    convertAssetPricesToBtcAtTransition(macro, priceForRest, btcPrice);
    setSharePriceAtBtcTransitionForAllCompanies(state);

    if (!macro.occurredEventIds) macro.occurredEventIds = [];
    macro.occurredEventIds.push('bitcoin_standard');
    pruneOccurredEventIds(macro.occurredEventIds);

    const event = BLACK_SWAN_EVENTS.find(e => e.id === 'bitcoin_standard');
    if (!event) return;

    const activeEvent: ActiveEvent = {
        id: event.id,
        name: event.name,
        description: event.description,
        startDate: new Date(state.currentDate),
        endDate: null,
        severity: event.severity,
        appliedEffects: [],
        isGood: event.isGood ?? false
    };
    macro.activeEvents.push(activeEvent);

    appendEvent(state, {
        id: uuidv4(),
        type: 'world_event',
        timestamp: new Date(state.currentDate),
        title: event.name,
        description: event.description,
        severity: event.severity,
        isGood: event.isGood ?? false,
        data: { eventId: 'bitcoin_standard' }
    });
}

/**
 * Trigger the singularity_near event when the scheduled date is reached (1 week after singularity tech unlock).
 * Pushes to activeEvents, appends to event log, and queues the cascade to singularity (1 week later).
 * Called from GameLoop when singularityEventScheduledFor is reached.
 */
export function triggerSingularityNearEvent(state: GameState): void {
    const event = BLACK_SWAN_EVENTS.find(e => e.id === 'singularity_near');
    if (!event) return;
    if (state.macro.activeEvents.some(e => e.id === 'singularity_near')) return;

    const macro = state.macro;
    if (!macro.occurredEventIds) macro.occurredEventIds = [];
    macro.occurredEventIds.push('singularity_near');
    pruneOccurredEventIds(macro.occurredEventIds);

    const activeEvent: ActiveEvent = {
        id: event.id,
        name: event.name,
        description: event.description,
        startDate: new Date(state.currentDate),
        endDate: null,
        severity: event.severity,
        appliedEffects: [],
        isGood: event.isGood ?? false
    };
    macro.activeEvents.push(activeEvent);

    appendEvent(state, {
        id: uuidv4(),
        type: 'world_event',
        timestamp: new Date(state.currentDate),
        title: event.name,
        description: event.description,
        severity: event.severity,
        isGood: event.isGood ?? false,
        data: { eventId: 'singularity_near' }
    });

    queueCascadeTriggers(event, state);
}

/**
 * Remove expired events from active list and clear their stock index factors.
 * Instant events (endDate === null) are kept in the list so clients receive them in the next
 * broadcast and can show the green/red popup; they are not removed here.
 */
export function cleanupExpiredEvents(state: GameState): void {
    const now = state.currentDate;
    const beforeIds = new Set(state.macro.activeEvents.map(e => e.id));
    state.macro.activeEvents = state.macro.activeEvents.filter(event => {
        if (event.endDate === null) {
            return true; // Keep instant events so clients can show popups
        }
        return event.endDate > now;
    });
    const afterIds = new Set(state.macro.activeEvents.map(e => e.id));
    const removedIds = [...beforeIds].filter(id => !afterIds.has(id));
    if (removedIds.length > 0 && state.macro.stockIndexEventFactors) {
        for (const id of removedIds) {
            delete state.macro.stockIndexEventFactors[id];
        }
    }
}
