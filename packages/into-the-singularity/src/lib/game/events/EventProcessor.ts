// Event Processor - Handles black swan event triggering and effects

import type { GameState, ActiveEvent, PendingCascade, BlackSwanEvent } from '../types';
import { BLACK_SWAN_EVENTS, getAvailableEvents, getBlockerEventIds, prerequisiteMet } from './eventCatalog';
import { calculateEndDate, daysBetween } from '../utils/dateUtils';
import {
    DAYS_PER_YEAR,
    BLACK_SWAN_GRACE_PERIOD_DAYS,
    MAX_OCCURRED_EVENT_IDS,
    GOVERNMENT_BTC_RESERVE_FRACTION,
    MEDIAN_HOME_BTC_INITIAL
} from '../constants/gameConstants';
import { appendEvent } from '../utils/eventLogUtils';
import { v4 as uuidv4 } from 'uuid';
import { applyPrimaryEffectsForEvent, applySecondaryEffectsForEvent } from './eventEffects';
import { getBtcSupplyInfo } from '../market/bitcoin';
import { queueCascadeTriggers } from './eventCascades';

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
 * Total BTC allocated is capped at allocable supply (maxGameHoldings). If bond value
 * would exceed that at market price, we allocate the available BTC proportionally and
 * revalue the Bitcoin price so total value is preserved (effective "raise the value of each BTC").
 */
function convertBondsToBitcoinForAllCompanies(state: GameState): void {
    const companies = getCompaniesMap(state);
    const macro = state.macro;
    const bondPrice = macro.assetPrices?.bondIndex ?? 0;
    const btcPrice = macro.assetPrices?.bitcoin ?? 0;
    if (bondPrice <= 0 || btcPrice <= 0) return;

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
    if (totalBondDollars <= 0) return;

    const totalBtcAtMarketPrice = totalBondDollars / btcPrice;

    if (totalBtcAtMarketPrice <= availableForConversion) {
        for (const { company, bondDollars } of entries) {
            company.portfolio!.bond_index = 0;
            company.cash += bondDollars;
            const btcToAdd = bondDollars / btcPrice;
            company.portfolio!.bitcoin = (company.portfolio!.bitcoin ?? 0) + btcToAdd;
            company.cash -= bondDollars;
        }
        return;
    }

    if (availableForConversion <= 0) {
        for (const { company, bondDollars } of entries) {
            company.portfolio!.bond_index = 0;
            company.cash += bondDollars;
        }
        return;
    }

    const effectiveBtcPrice = totalBondDollars / availableForConversion;
    for (const { company, bondDollars } of entries) {
        company.portfolio!.bond_index = 0;
        const btcShare = availableForConversion * (bondDollars / totalBondDollars);
        company.portfolio!.bitcoin = (company.portfolio!.bitcoin ?? 0) + btcShare;
    }
    macro.assetPrices!.bitcoin = effectiveBtcPrice;
}

/**
 * At Bitcoin standard transition: merge each company's portfolio.bitcoin into cash (as fiat value)
 * and zero portfolio.bitcoin so Cash and portfolio "Bitcoin" display the same. Call after convertBondsToBitcoinForAllCompanies.
 */
function mergePortfolioBitcoinIntoCashForAllCompanies(state: GameState): void {
    const companies = getCompaniesMap(state);
    const btcPrice = state.macro.assetPrices?.bitcoin ?? 0;
    if (btcPrice <= 0) return;

    for (const company of companies.values()) {
        if (company.status !== 'active') continue;
        if (!company.portfolio || typeof company.portfolio !== 'object') continue;
        const btc = company.portfolio.bitcoin ?? 0;
        if (btc <= 0) continue;
        company.cash += btc * btcPrice;
        company.portfolio.bitcoin = 0;
    }
}

/**
 * At Bitcoin standard transition: convert each company's cash, debt, and credit from fiat to BTC
 * so that from then on these are stored in BTC. Call after mergePortfolioBitcoinIntoCashForAllCompanies.
 */
function convertCashToBtcForAllCompanies(state: GameState): void {
    const companies = getCompaniesMap(state);
    const btcPrice = state.macro.assetPrices?.bitcoin ?? 0;
    if (btcPrice <= 0) return;

    for (const company of companies.values()) {
        if (company.status !== 'active') continue;
        company.cash = company.cash / btcPrice;
        if (company.totalDebt != null && company.totalDebt > 0) {
            company.totalDebt = company.totalDebt / btcPrice;
        }
        if (company.creditUsed != null && company.creditUsed > 0) {
            company.creditUsed = company.creditUsed / btcPrice;
        }
        if (company.creditLine != null && company.creditLine > 0) {
            company.creditLine = company.creditLine / btcPrice;
        }
        if (company.valuation != null && company.valuation > 0) {
            company.valuation = company.valuation / btcPrice;
        }
        if (company.valuationAtStartOfYear != null && company.valuationAtStartOfYear > 0) {
            company.valuationAtStartOfYear = company.valuationAtStartOfYear / btcPrice;
        }
    }
}

/**
 * At Bitcoin standard transition: governments use a synthetic BTC reserve (fraction of allocable supply)
 * to perform a one-time partial paydown of sovereign debt. Sets macro.debtToGdp to the new value.
 * Optionally appends an event log entry with before/after debt-to-GDP.
 */
function applyDebtPaydownAtBitcoinStandard(state: GameState): void {
    const macro = state.macro;
    const globalGdp = macro.globalGdp ?? 100_000_000_000_000;
    const bitcoinPrice = macro.assetPrices?.bitcoin ?? 0;
    if (bitcoinPrice <= 0 || globalGdp <= 0) return;

    const companies = getCompaniesMap(state);
    const { maxGameHoldings } = getBtcSupplyInfo(macro, companies);
    const governmentReserveBtc = maxGameHoldings * GOVERNMENT_BTC_RESERVE_FRACTION;

    const debtInBtc = (macro.debtToGdp * globalGdp) / bitcoinPrice;
    const btcUsedForPaydown = Math.min(governmentReserveBtc, debtInBtc);
    const debtReduction = btcUsedForPaydown * bitcoinPrice;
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
 * Set BTC-numeraire GDP and velocity at transition. Called from triggerBitcoinStandardEvent.
 */
function setGdpBtcAtBitcoinStandardTransition(macro: import('../types').MacroState): void {
    const globalGdp = macro.globalGdp ?? 100_000_000_000_000;
    const bitcoinPrice = macro.assetPrices?.bitcoin ?? 1;
    if (bitcoinPrice <= 0) return;
    macro.globalGdpBtc = globalGdp / bitcoinPrice;
    if (macro.velocityOfMoney == null) macro.velocityOfMoney = 1.0;
    if (macro.medianHomePriceBtc == null) macro.medianHomePriceBtc = MEDIAN_HOME_BTC_INITIAL;
}

/**
 * Trigger the bitcoin_standard event when the game transitions to Bitcoin standard.
 * Called from GameLoop after checkMonetaryStandardTransition. Pushes to occurredEventIds,
 * adds ActiveEvent to activeEvents, and appends to event log so the client shows the popup.
 * Converts all companies' bond holdings to Bitcoin at market price.
 * @throws if macro.assetPrices.bitcoin is missing or <= 0 (indicates a logic bug; fail fast).
 */
export function triggerBitcoinStandardEvent(state: GameState): void {
    const macro = state.macro;
    const btcPrice = macro.assetPrices?.bitcoin;
    if (btcPrice == null || btcPrice <= 0 || !Number.isFinite(btcPrice)) {
        throw new Error(
            `Bitcoin standard transition requires a valid assetPrices.bitcoin (got ${btcPrice}). ` +
                'Ensure macro.assetPrices.bitcoin is set and positive before monetary standard can transition to bitcoin.'
        );
    }
    convertBondsToBitcoinForAllCompanies(state);
    mergePortfolioBitcoinIntoCashForAllCompanies(state);
    convertCashToBtcForAllCompanies(state);
    applyDebtPaydownAtBitcoinStandard(state);
    setGdpBtcAtBitcoinStandardTransition(macro);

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
