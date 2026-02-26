// Event Processor - Handles black swan event triggering and effects

import type { GameState, ActiveEvent, PendingCascade, BlackSwanEvent, CascadeTrigger } from '../types';
import type { EventEffect } from '../types';
import { BLACK_SWAN_EVENTS, getAvailableEvents, prerequisiteMet } from './eventCatalog';
import { applyEventEffect } from './eventEffectHandlers';
import { calculateEndDate, daysBetween } from '../utils/dateUtils';
import { DAYS_PER_YEAR, BLACK_SWAN_GRACE_PERIOD_DAYS } from '../constants/gameConstants';
import { appendEvent } from '../utils/eventLogUtils';
import { v4 as uuidv4 } from 'uuid';

/**
 * Alien collaboration can unlock warp_speed or energy_free as a tech gift.
 * Bypasses normal prerequisites.
 */
function applyAlienCollaborationTechUnlock(effect: EventEffect, state: GameState): void {
    if (effect.type !== 'tech_milestone_unlock' || effect.target !== 'warp_speed') return;
    if (state.macro.achievedMilestones.includes('warp_speed')) {
        if (!state.macro.achievedMilestones.includes('energy_free')) {
            state.macro.achievedMilestones.push('energy_free');
        }
    } else {
        state.macro.achievedMilestones.push('warp_speed');
    }
}

function applyStockFactorForEffect(effect: EventEffect, eventId: string, macro: GameState['macro']): void {
    if (effect.type !== 'stock_change' || effect.target === 'bond_index') return;
    const factors = macro.stockIndexEventFactors ?? {};
    macro.stockIndexEventFactors = factors;
    factors[eventId] = (factors[eventId] ?? 1.0) * (effect.factor ?? 1.0);
}

/**
 * Apply primary effects for a triggered event (alien_collaboration special case + stock factors).
 */
function applyPrimaryEffectsForEvent(event: BlackSwanEvent, state: GameState): void {
    const { macro } = state;
    for (const effect of event.primaryEffects) {
        if (
            event.id === 'alien_collaboration' &&
            effect.type === 'tech_milestone_unlock' &&
            effect.target === 'warp_speed'
        ) {
            applyAlienCollaborationTechUnlock(effect, state);
        } else {
            applyEventEffect(effect, macro);
        }
        applyStockFactorForEffect(effect, event.id, macro);
    }
}

/**
 * Roll for and apply secondary effects; update activeEvent.appliedEffects and stock factors.
 */
function applySecondaryEffectsForEvent(event: BlackSwanEvent, state: GameState, activeEvent: ActiveEvent): void {
    const { macro } = state;
    for (const secondary of event.secondaryEffects) {
        if (Math.random() < secondary.probability) {
            applyEventEffect(secondary.effect, macro);
            activeEvent.appliedEffects.push(secondary.effect);
            applyStockFactorForEffect(secondary.effect, event.id, macro);
        }
    }
}

/**
 * Queue cascade triggers: exclusive (weighted pick one) or independent (per-trigger roll).
 */
function queueCascadeTriggers(event: BlackSwanEvent, state: GameState): void {
    if (event.cascadeMode === 'exclusive' && event.cascadeTriggers.length > 0) {
        const totalWeight = event.cascadeTriggers.reduce((sum, c) => sum + c.probability, 0);
        if (totalWeight > 0) {
            const roll = Math.random() * totalWeight;
            let cumulative = 0;
            for (const cascadeTrigger of event.cascadeTriggers) {
                cumulative += cascadeTrigger.probability;
                if (roll <= cumulative) {
                    queueCascadeEvent(cascadeTrigger, state);
                    break;
                }
            }
        }
    } else {
        for (const cascadeTrigger of event.cascadeTriggers) {
            if (Math.random() < cascadeTrigger.probability) {
                queueCascadeEvent(cascadeTrigger, state);
            }
        }
    }
}

/**
 * Process black swan events for a single day
 * Returns list of newly triggered events.
 * No new event rolls during the grace period after game start; cascades and cleanup still run.
 */
export function processBlackSwanEvents(state: GameState): ActiveEvent[] {
    const triggeredEvents: ActiveEvent[] = [];
    const daysSinceStart = daysBetween(state.config.startDate, state.currentDate);
    if (daysSinceStart < BLACK_SWAN_GRACE_PERIOD_DAYS) {
        checkPendingCascades(state);
        cleanupExpiredEvents(state);
        return triggeredEvents;
    }
    const gameYear = state.currentDate.getFullYear();
    const availableEvents = getAvailableEvents(
        {
            achievedMilestones: state.macro.achievedMilestones,
            unemploymentRate: state.macro.unemploymentRate,
            occurredEventIds: state.macro.occurredEventIds ?? []
        },
        gameYear
    );

    for (const event of availableEvents) {
        if (state.macro.activeEvents.some(e => e.id === event.id)) continue;

        const adjustedProbability = event.baseProbability * state.config.blackSwanMultiplier;
        const dailyProbability = adjustedProbability / DAYS_PER_YEAR;

        if (Math.random() < dailyProbability) {
            const activeEvent = triggerEvent(event, state);
            triggeredEvents.push(activeEvent);
            applyPrimaryEffectsForEvent(event, state);
            applySecondaryEffectsForEvent(event, state, activeEvent);
            queueCascadeTriggers(event, state);
        }
    }

    checkPendingCascades(state);
    cleanupExpiredEvents(state);
    return triggeredEvents;
}

/**
 * Trigger an event and add it to active events
 */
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

    return activeEvent;
}

/**
 * Queue a cascade event for later triggering
 */
function queueCascadeEvent(cascade: Pick<CascadeTrigger, 'targetEvent' | 'delay'>, state: GameState): void {
    const triggerDate = calculateEndDate(state.currentDate, cascade.delay);
    if (triggerDate) {
        state.macro.pendingCascades.push({
            eventId: cascade.targetEvent,
            triggerDate
        });
    }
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
        unemploymentRate: state.macro.unemploymentRate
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
function convertBondsToBitcoinForAllCompanies(state: GameState): void {
    const companies =
        state.companies instanceof Map
            ? state.companies
            : new Map(Object.entries((state.companies as Record<string, import('../types').Company>) || {}));
    const macro = state.macro;
    const bondPrice = macro.assetPrices?.bondIndex ?? 0;
    const btcPrice = macro.assetPrices?.bitcoin ?? 0;
    if (bondPrice <= 0 || btcPrice <= 0) return;

    for (const company of companies.values()) {
        if (company.status !== 'active') continue;
        if (!company.portfolio || typeof company.portfolio !== 'object') continue;
        const bondQty = company.portfolio.bond_index ?? 0;
        if (bondQty <= 0) continue;

        const dollarsFromBonds = bondQty * bondPrice;
        company.portfolio.bond_index = 0;
        company.cash += dollarsFromBonds;
        const btcToAdd = dollarsFromBonds / btcPrice;
        company.portfolio.bitcoin = (company.portfolio.bitcoin ?? 0) + btcToAdd;
        company.cash -= dollarsFromBonds;
    }
}

/**
 * Trigger the bitcoin_standard event when the game transitions to Bitcoin standard.
 * Called from GameLoop after checkMonetaryStandardTransition. Pushes to occurredEventIds,
 * adds ActiveEvent to activeEvents, and appends to event log so the client shows the popup.
 * Converts all companies' bond holdings to Bitcoin at market price.
 */
export function triggerBitcoinStandardEvent(state: GameState): void {
    convertBondsToBitcoinForAllCompanies(state);

    const macro = state.macro;
    if (!macro.occurredEventIds) macro.occurredEventIds = [];
    macro.occurredEventIds.push('bitcoin_standard');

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
