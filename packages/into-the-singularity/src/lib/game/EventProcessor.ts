// Event Processor - Handles black swan event triggering and effects

import type { GameState, MacroState, ActiveEvent, PendingCascade, EventEffect, EventDuration } from './types';
import { BLACK_SWAN_EVENTS, getAvailableEvents } from './eventCatalog';

/**
 * Process black swan events for a single day
 * Returns list of newly triggered events
 */
export function processBlackSwanEvents(
    state: GameState
): ActiveEvent[] {
    const triggeredEvents: ActiveEvent[] = [];
    const gameYear = state.currentDate.getFullYear();
    
    // Get available events (prerequisites met)
    const availableEvents = getAvailableEvents(
        {
            achievedMilestones: state.macro.achievedMilestones,
            unemploymentRate: state.macro.unemploymentRate,
        },
        gameYear
    );
    
    // Check each event for triggering
    for (const event of availableEvents) {
        // Skip if already active
        if (state.macro.activeEvents.some(e => e.id === event.id)) {
            continue;
        }
        
        // Calculate daily probability
        const adjustedProbability = event.baseProbability * state.config.blackSwanMultiplier;
        const dailyProbability = adjustedProbability / 365;
        
        // Roll for trigger
        if (Math.random() < dailyProbability) {
            const activeEvent = triggerEvent(event, state);
            triggeredEvents.push(activeEvent);
            
            // Apply primary effects
            for (const effect of event.primaryEffects) {
                applyEventEffect(effect, state.macro);
            }
            
            // Roll for secondary effects
            for (const secondary of event.secondaryEffects) {
                if (Math.random() < secondary.probability) {
                    applyEventEffect(secondary.effect, state.macro);
                    activeEvent.appliedEffects.push(secondary.effect);
                }
            }
            
            // Queue cascade events
            for (const cascade of event.cascadeTriggers) {
                if (Math.random() < cascade.probability) {
                    queueCascadeEvent(cascade, state);
                }
            }
        }
    }
    
    // Check for pending cascades
    checkPendingCascades(state);
    
    // Clean up expired events
    cleanupExpiredEvents(state);
    
    return triggeredEvents;
}

/**
 * Trigger an event and add it to active events
 */
function triggerEvent(
    event: typeof BLACK_SWAN_EVENTS[0],
    state: GameState
): ActiveEvent {
    const endDate = calculateEndDate(state.currentDate, event.duration);
    
    const activeEvent: ActiveEvent = {
        id: event.id,
        name: event.name,
        description: event.description,
        startDate: new Date(state.currentDate),
        endDate,
        severity: event.severity,
        appliedEffects: [...event.primaryEffects],
    };
    
    state.macro.activeEvents.push(activeEvent);
    
    return activeEvent;
}

/**
 * Calculate end date from duration
 */
function calculateEndDate(startDate: Date, duration: EventDuration): Date | null {
    if (duration.type === 'instant') {
        return null;
    }
    
    const endDate = new Date(startDate);
    
    switch (duration.type) {
        case 'days':
            endDate.setDate(endDate.getDate() + duration.count);
            break;
        case 'weeks':
            endDate.setDate(endDate.getDate() + duration.count * 7);
            break;
        case 'months':
            endDate.setMonth(endDate.getMonth() + duration.count);
            break;
        case 'years':
            endDate.setFullYear(endDate.getFullYear() + duration.count);
            break;
    }
    
    return endDate;
}

/**
 * Apply an event effect to the macro state
 */
function applyEventEffect(effect: EventEffect, macro: MacroState): void {
    switch (effect.type) {
        case 'stock_change':
            if (effect.target === 'bond_index') {
                macro.assetPrices.bond_index *= effect.factor || 1.0;
            } else {
                macro.assetPrices.stock_index *= effect.factor || 1.0;
            }
            break;
            
        case 'gdp_change':
            macro.gdpGrowthRate += effect.absolute || 0;
            break;
            
        case 'unemployment_change':
            macro.unemploymentRate = Math.max(0, Math.min(1, macro.unemploymentRate + (effect.absolute || 0)));
            break;
            
        case 'inflation_change':
            macro.inflationRate += effect.absolute || 0;
            break;
            
        case 'fiat_confidence_change':
            macro.fiatConfidence = Math.max(0, Math.min(100, macro.fiatConfidence + (effect.absolute || 0)));
            break;
            
        case 'bitcoin_price_change':
            macro.assetPrices.bitcoin *= effect.factor || 1.0;
            break;
            
        case 'bitcoin_adoption_change':
            macro.bitcoinAdoption = Math.max(0, Math.min(1, macro.bitcoinAdoption + (effect.absolute || 0)));
            break;
            
        case 'market_sentiment_change':
            macro.marketSentiment = Math.max(-100, Math.min(100, macro.marketSentiment + (effect.absolute || 0)));
            break;
            
        case 'fear_index_change':
            macro.fearIndex = Math.max(0, Math.min(100, macro.fearIndex + (effect.absolute || 0)));
            break;
            
        case 'industry_tam_multiply':
            // Industry TAM changes are handled in revenue calculations
            // Store as a modifier in macro state (simplified)
            if (!macro.industryTAMModifiers) {
                macro.industryTAMModifiers = {};
            }
            if (effect.target) {
                const current = macro.industryTAMModifiers[effect.target] || 1.0;
                macro.industryTAMModifiers[effect.target] = current * (effect.factor || 1.0);
            }
            break;
            
        case 'industry_tam_collapse':
            if (!macro.industryTAMModifiers) {
                macro.industryTAMModifiers = {};
            }
            if (effect.target) {
                macro.industryTAMModifiers[effect.target] = 0.01; // Near collapse
            }
            break;
            
        case 'political_stability_change':
            macro.politicalStability = Math.max(0, Math.min(100, macro.politicalStability + (effect.absolute || 0)));
            break;
            
        case 'regulatory_change':
            // Apply to all industries (simplified)
            for (const industry of Object.keys(macro.regulatoryEnvironment) as Array<keyof typeof macro.regulatoryEnvironment>) {
                macro.regulatoryEnvironment[industry] = Math.max(0, Math.min(1, 
                    macro.regulatoryEnvironment[industry] + (effect.absolute || 0)
                ));
            }
            break;
            
        case 'ai_adoption_change':
            // Increase global AI population growth
            if (macro.globalAIPopulation && typeof macro.globalAIPopulation === 'object') {
                const growthFactor = 1 + (effect.absolute || 0);
                if ('total' in macro.globalAIPopulation) {
                    (macro.globalAIPopulation as any).total *= growthFactor;
                }
            }
            break;
            
        case 'energy_cost_change':
            macro.energyCostMultiplier *= effect.factor || 1.0;
            break;
    }
}

/**
 * Queue a cascade event for later triggering
 */
function queueCascadeEvent(
    cascade: { targetEvent: string; delay: EventDuration },
    state: GameState
): void {
    const triggerDate = calculateEndDate(state.currentDate, cascade.delay);
    if (triggerDate) {
        state.macro.pendingCascades.push({
            eventId: cascade.targetEvent,
            triggerDate,
        });
    }
}

/**
 * Check for pending cascade events that should trigger
 */
function checkPendingCascades(state: GameState): void {
    const now = state.currentDate;
    const toTrigger: PendingCascade[] = [];
    
    for (const cascade of state.macro.pendingCascades) {
        if (cascade.triggerDate <= now) {
            toTrigger.push(cascade);
        }
    }
    
    // Remove triggered cascades
    state.macro.pendingCascades = state.macro.pendingCascades.filter(
        c => !toTrigger.some(t => t.eventId === c.eventId && t.triggerDate.getTime() === c.triggerDate.getTime())
    );
    
    // Trigger cascade events
    for (const cascade of toTrigger) {
        const event = BLACK_SWAN_EVENTS.find(e => e.id === cascade.eventId);
        if (event && !state.macro.activeEvents.some(e => e.id === event.id)) {
            triggerEvent(event, state);
            // Apply effects
            for (const effect of event.primaryEffects) {
                applyEventEffect(effect, state.macro);
            }
        }
    }
}

/**
 * Remove expired events from active list
 */
function cleanupExpiredEvents(state: GameState): void {
    const now = state.currentDate;
    state.macro.activeEvents = state.macro.activeEvents.filter(event => {
        if (event.endDate === null) {
            return false; // Instant events are removed immediately
        }
        return event.endDate > now;
    });
}

