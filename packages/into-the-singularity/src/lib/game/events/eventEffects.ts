// Primary and secondary effect application for black swan events

import type { RandomNumberGenerator } from 'multiplayer-framework/shared';
import type { GameState, ActiveEvent, BlackSwanEvent } from '../types';
import type { EventEffect } from '../types';
import { recordGlobalMilestoneAchievement } from '../techTree/techMilestoneCatalogSync';
import { applyEventEffect } from './eventEffectHandlers';

function applyAlienCollaborationTechUnlock(effect: EventEffect, state: GameState): void {
    if (effect.type !== 'tech_milestone_unlock' || effect.target !== 'warp_speed') return;
    const d = state.currentDate;
    if (state.macro.achievedMilestones.includes('warp_speed')) {
        if (!state.macro.achievedMilestones.includes('energy_free')) {
            recordGlobalMilestoneAchievement(state.macro, 'energy_free', d);
        }
        return;
    }
    recordGlobalMilestoneAchievement(state.macro, 'warp_speed', d);
}

export function applyStockFactorForEffect(effect: EventEffect, eventId: string, macro: GameState['macro']): void {
    if (effect.type !== 'stock_change' || effect.target === 'bond_index') return;
    const factors = macro.stockIndexEventFactors ?? {};
    macro.stockIndexEventFactors = factors;
    factors[eventId] = (factors[eventId] ?? 1.0) * (effect.factor ?? 1.0);
}

export function applyTechProgressEventFactorForEffect(
    effect: EventEffect,
    eventId: string,
    macro: GameState['macro']
): void {
    if (effect.type !== 'tech_progress_event_factor') return;
    const factors = macro.techProgressEventFactors ?? {};
    macro.techProgressEventFactors = factors;
    factors[eventId] = (factors[eventId] ?? 1.0) * (effect.factor ?? 1.0);
}

function applyOnePrimaryEffect(event: BlackSwanEvent, effect: EventEffect, state: GameState): void {
    const { macro } = state;
    const isAlienWarpSpeed =
        event.id === 'alien_collaboration' && effect.type === 'tech_milestone_unlock' && effect.target === 'warp_speed';
    if (isAlienWarpSpeed) {
        applyAlienCollaborationTechUnlock(effect, state);
        applyStockFactorForEffect(effect, event.id, macro);
        return;
    }
    let effectToApply = effect;
    if (event.id === 'quantum_cryptography_break' && effect.type === 'bitcoin_adoption_change') {
        const hasBtcQuantumProof = (state.macro.occurredEventIds ?? []).includes('btc_quantum_proof');
        effectToApply = {
            ...effect,
            absolute: hasBtcQuantumProof ? 15 : -15
        };
    }
    applyEventEffect(effectToApply, macro, { currentDate: state.currentDate });
    applyStockFactorForEffect(effectToApply, event.id, macro);
    applyTechProgressEventFactorForEffect(effectToApply, event.id, macro);
}

export function applyPrimaryEffectsForEvent(event: BlackSwanEvent, state: GameState): void {
    for (const effect of event.primaryEffects) {
        applyOnePrimaryEffect(event, effect, state);
    }
}

export function applySecondaryEffectsForEvent(
    event: BlackSwanEvent,
    state: GameState,
    activeEvent: ActiveEvent,
    rng: RandomNumberGenerator
): void {
    const { macro } = state;
    for (const secondary of event.secondaryEffects) {
        if (rng.next() < secondary.probability) {
            applyEventEffect(secondary.effect, macro, { currentDate: state.currentDate });
            activeEvent.appliedEffects.push(secondary.effect);
            applyStockFactorForEffect(secondary.effect, event.id, macro);
            applyTechProgressEventFactorForEffect(secondary.effect, event.id, macro);
        }
    }
}
