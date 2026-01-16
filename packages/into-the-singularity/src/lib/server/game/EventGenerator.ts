/**
 * Generates periodic and company-specific events
 */

import type { GameState, Company, GameEvent } from '$lib/game/types';
import { MAX_EVENT_LOG_SIZE } from '$lib/game/constants/gameConstants';
import { v4 as uuidv4 } from 'uuid';

/**
 * Process company-specific events
 */
export function processCompanyEvents(
    company: Company,
    state: GameState,
    companyMetrics: Map<string, { productQuality: number; brandStrength: number }>
): void {
    // Employee leave/join based on morale and budget
    if (Math.random() < 0.01) { // 1% chance per day
        const morale = company.humanWorkforce.morale;
        if (morale < 50 && company.humanEmployees > 0) {
            const leaving = Math.floor(Math.random() * 3) + 1;
            company.humanEmployees = Math.max(0, company.humanEmployees - leaving);
            company.humanWorkforce.count = company.humanEmployees;
            logEvent(state, {
                id: uuidv4(),
                type: 'employee_leave',
                timestamp: new Date(state.currentDate),
                title: `${company.name}: Employees Leaving`,
                description: `${leaving} employee(s) left due to low morale (${morale.toFixed(0)}/100)`,
                companyId: company.id,
                companyName: company.name,
                data: { count: leaving, morale }
            });
        }
    }

    // Employee join if budget allows
    if (Math.random() < 0.005 && company.weeklyBudgetRemaining && company.weeklyBudgetRemaining > 10000) {
        const joining = Math.floor(Math.random() * 2) + 1;
        company.humanEmployees += joining;
        company.humanWorkforce.count = company.humanEmployees;
        logEvent(state, {
            id: uuidv4(),
            type: 'employee_join',
            timestamp: new Date(state.currentDate),
            title: `${company.name}: New Hires`,
            description: `${joining} new employee(s) joined the company`,
            companyId: company.id,
            companyName: company.name,
            data: { count: joining }
        });
    }

    // Track significant company metric changes
    const prevMetrics = companyMetrics.get(company.id) || {
        productQuality: company.productQuality,
        brandStrength: company.brandStrength
    };
    const prevQuality = prevMetrics.productQuality;
    const prevBrand = prevMetrics.brandStrength;

    // Check for significant changes (5+ points)
    if (Math.abs(company.productQuality - prevQuality) > 5) {
        logEvent(state, {
            id: uuidv4(),
            type: 'company_metric_change',
            timestamp: new Date(state.currentDate),
            title: `${company.name}: Product Quality Change`,
            description: `Product quality changed from ${prevQuality.toFixed(1)} to ${company.productQuality.toFixed(1)}`,
            companyId: company.id,
            companyName: company.name,
            data: { metric: 'productQuality', oldValue: prevQuality, newValue: company.productQuality }
        });
    }
    if (Math.abs(company.brandStrength - prevBrand) > 5) {
        logEvent(state, {
            id: uuidv4(),
            type: 'company_metric_change',
            timestamp: new Date(state.currentDate),
            title: `${company.name}: Brand Strength Change`,
            description: `Brand strength changed from ${prevBrand.toFixed(1)} to ${company.brandStrength.toFixed(1)}`,
            companyId: company.id,
            companyName: company.name,
            data: { metric: 'brandStrength', oldValue: prevBrand, newValue: company.brandStrength }
        });
    }

    // Update tracked metrics
    companyMetrics.set(company.id, {
        productQuality: company.productQuality,
        brandStrength: company.brandStrength
    });
}

/**
 * Generate periodic events (unemployment releases, world events)
 */
export function generatePeriodicEvents(state: GameState): void {
    const dayOfWeek = state.currentDate.getDay();
    const dayOfMonth = state.currentDate.getDate();

    // Unemployment releases on first Friday of month
    if (dayOfWeek === 5 && dayOfMonth <= 7) {
        logEvent(state, {
            id: uuidv4(),
            type: 'unemployment_release',
            timestamp: new Date(state.currentDate),
            title: 'Unemployment Report Released',
            description: `Unemployment rate: ${(state.macro.unemploymentRate * 100).toFixed(2)}%`,
            data: { unemploymentRate: state.macro.unemploymentRate }
        });
    }

    // World events (political, strikes, etc.) - rare
    if (Math.random() < 0.001) { // 0.1% chance per day
        const events = [
            { title: 'Political Leadership Change', desc: 'New political leadership announced in major economy' },
            { title: 'Major Strike', desc: 'Workers strike across multiple industries' },
            { title: 'Civil Unrest', desc: 'Riots reported in major cities' },
            { title: 'Terrorist Attack', desc: 'Security incident reported' },
            { title: 'Economic Summit', desc: 'World leaders meet to discuss economic policy' }
        ];
        const event = events[Math.floor(Math.random() * events.length)];
        logEvent(state, {
            id: uuidv4(),
            type: 'world_event',
            timestamp: new Date(state.currentDate),
            title: event.title,
            description: event.desc,
            severity: Math.random() < 0.3 ? 3 : 2
        });
    }

    // Macro econometric changes
    if (Math.random() < 0.002) { // 0.2% chance per day
        const changes = [
            { metric: 'GDP Growth', value: state.macro.gdpGrowthRate, format: (v: number) => `${(v * 100).toFixed(2)}%` },
            { metric: 'Inflation Rate', value: state.macro.inflationRate, format: (v: number) => `${(v * 100).toFixed(2)}%` },
            { metric: 'Political Stability', value: state.macro.politicalStability, format: (v: number) => `${v.toFixed(1)}/100` }
        ];
        const change = changes[Math.floor(Math.random() * changes.length)];
        logEvent(state, {
            id: uuidv4(),
            type: 'macro_change',
            timestamp: new Date(state.currentDate),
            title: `${change.metric} Update`,
            description: `Current ${change.metric}: ${change.format(change.value)}`,
            data: { metric: change.metric, value: change.value }
        });
    }
}

/**
 * Log an event to the event log
 */
function logEvent(state: GameState, event: GameEvent): void {
    state.eventLog.push(event);
    // Keep only recent events
    if (state.eventLog.length > MAX_EVENT_LOG_SIZE) {
        state.eventLog = state.eventLog.slice(-MAX_EVENT_LOG_SIZE);
    }
}
