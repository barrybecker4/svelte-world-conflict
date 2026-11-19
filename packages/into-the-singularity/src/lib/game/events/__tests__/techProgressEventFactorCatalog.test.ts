import { describe, it, expect } from 'vitest';
import { BLACK_SWAN_EVENTS } from '#lib/game/events/definitions/index.js';
import { applyPrimaryEffectsForEvent } from '#lib/game/events/eventEffects.js';
import { findBlackSwanEvent } from '#lib/game/events/processor/core.js';
import type { BlackSwanEvent, EventEffect, GameState, MacroState } from '#lib/game/types.js';

function primaryHasTechProgressFactor(event: BlackSwanEvent): boolean {
    return event.primaryEffects.some(e => e.type === 'tech_progress_event_factor');
}

function minimalState(): GameState {
    return {
        currentDate: new Date('2030-06-15'),
        companies: new Map(),
        config: { startDate: new Date('2030-01-01'), blackSwanMultiplier: 1 } as GameState['config'],
        macro: {
            activeEvents: [],
            pendingCascades: [],
            occurredEventIds: [],
            achievedMilestones: [],
            unemploymentRate: 0.05,
            inflationRate: 0.02,
            debtToGdp: 1,
            assetPrices: { stockIndex: 100, bondIndex: 100, gold: 100, bitcoin: 100, realEstate: 100 },
            stockIndexEventFactors: {}
        } as unknown as MacroState,
        events: [],
        eventLog: [],
        proposals: new Map(),
        alliances: [],
        techMilestones: [],
        tickCount: 0,
        timeControl: {} as GameState['timeControl'],
        macroHistory: []
    } as unknown as GameState;
}

describe('BLACK_SWAN_EVENTS tech_progress_event_factor coverage', () => {
    it('most high-impact events expose a tech_progress_event_factor in primaryEffects', () => {
        const withFactor = BLACK_SWAN_EVENTS.filter(primaryHasTechProgressFactor);
        expect(withFactor.length).toBeGreaterThanOrEqual(25);
    });

    it('spot-check severity bands: collapse near nuclear_war_collapse, mild near cyberattack', () => {
        const collapse = findBlackSwanEvent('nuclear_war_collapse');
        const cyber = findBlackSwanEvent('cyberattack');
        expect(collapse?.primaryEffects.some(isTechProgressEffect)).toBe(true);
        expect(cyber?.primaryEffects.some(isTechProgressEffect)).toBe(true);
        const collapseFx = collapse?.primaryEffects.find(isTechProgressEffect) as Extract<
            EventEffect,
            { type: 'tech_progress_event_factor' }
        >;
        const cyberFx = cyber?.primaryEffects.find(isTechProgressEffect) as Extract<
            EventEffect,
            { type: 'tech_progress_event_factor' }
        >;
        expect(collapseFx.factor).toBe(0.4);
        expect(cyberFx.factor).toBeGreaterThan(0.9);
        expect(cyberFx.factor).toBeLessThan(1);
    });

    it('good-news events may use factor above 1', () => {
        const treaty = findBlackSwanEvent('ai_safety_treaty');
        const accord = findBlackSwanEvent('quantum_security_accord');
        const yes = treaty?.primaryEffects.find(isTechProgressEffect) as
            | Extract<EventEffect, { type: 'tech_progress_event_factor' }>
            | undefined;
        const acc = accord?.primaryEffects.find(isTechProgressEffect) as
            | Extract<EventEffect, { type: 'tech_progress_event_factor' }>
            | undefined;
        expect(yes?.factor).toBeGreaterThan(1);
        expect(acc?.factor).toBeGreaterThan(1);
    });

    it('applyPrimaryEffectsForEvent stores combined factor under event id', () => {
        const event = findBlackSwanEvent('major_war');
        expect(event).toBeDefined();
        if (!event) return;
        const state = minimalState();
        applyPrimaryEffectsForEvent(event, state);
        expect(state.macro.techProgressEventFactors?.major_war).toBeCloseTo(0.87, 5);
    });
});

function isTechProgressEffect(e: EventEffect): e is Extract<EventEffect, { type: 'tech_progress_event_factor' }> {
    return e.type === 'tech_progress_event_factor';
}
