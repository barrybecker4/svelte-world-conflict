import type { RandomNumberGenerator } from 'multiplayer-framework/shared';
import type { GameState, PendingCascade } from '../../types';
import { getResolvedPolicyOutcome } from '../../policy/policyOutcomeLedger';
import { blockerIsActive, isBlockedByAchievedMilestones, prerequisiteMet } from '../eventCatalog';
import { applyPrimaryEffectsForEvent, applySecondaryEffectsForEvent } from '../eventEffects';
import { queueCascadeTriggers } from '../eventCascades';
import { BTC_TRANSITION_STRATEGIC_COMMITMENT_ID } from '../../macro/bitcoinTransitionPath';
import { triggerBitcoinStandardEvent } from './bitcoinStandard';
import { appendTriggeredEventToLog, activateEvent, findBlackSwanEvent, isEventActive } from './core';
import { applyGradualMultiYearActivationEffects, isMultiYearGradualEventId } from './multiYearGradualBlackSwan';

const BITCOIN_STANDARD_PENALTY_CONVERSION_MULTIPLIER = 2;

function getBitcoinStandardCascadeConversionMultiplier(macro: GameState['macro']): number {
    if (macro.btcTransitionPath === 'gradual') return 1;
    if (
        macro.btcTransitionPath == null &&
        (macro.occurredEventIds ?? []).includes(BTC_TRANSITION_STRATEGIC_COMMITMENT_ID)
    ) {
        return 1;
    }
    return BITCOIN_STANDARD_PENALTY_CONVERSION_MULTIPLIER;
}

function createCascadeKey(cascade: PendingCascade): string {
    return `${cascade.eventId}:${cascade.triggerDate.getTime()}`;
}

function takeDueCascades(state: GameState): PendingCascade[] {
    const currentTime = state.currentDate.getTime();
    const dueCascades = state.macro.pendingCascades.filter(cascade => cascade.triggerDate.getTime() <= currentTime);
    if (dueCascades.length === 0) return [];
    const dueCascadeKeys = new Set(dueCascades.map(createCascadeKey));
    state.macro.pendingCascades = state.macro.pendingCascades.filter(
        cascade => !dueCascadeKeys.has(createCascadeKey(cascade))
    );
    return dueCascades;
}

function getPrerequisiteContext(state: GameState) {
    return {
        achievedMilestones: state.macro.achievedMilestones,
        unemploymentRate: state.macro.unemploymentRate,
        inflationRate: state.macro.inflationRate,
        debtToGdp: state.macro.debtToGdp
    };
}

function eventCanTriggerFromCascade(state: GameState, eventId: string): boolean {
    const event = findBlackSwanEvent(eventId);
    if (!event) return false;
    if (isEventActive(state, event.id)) return false;

    const occurredEventIds = state.macro.occurredEventIds ?? [];
    if (!event.repeatable && occurredEventIds.includes(eventId)) return false;

    const requiredOccurred = event.requiredOccurredEvents;
    if (requiredOccurred?.length && !requiredOccurred.every(id => occurredEventIds.includes(id))) {
        return false;
    }

    const prerequisiteContext = getPrerequisiteContext(state);
    const prerequisitesMet =
        event.prerequisites == null ||
        event.prerequisites.every(prerequisite => prerequisiteMet(prerequisite, prerequisiteContext));
    if (!prerequisitesMet) return false;

    const isBlocked =
        event.blockedByEvents != null &&
        event.blockedByEvents.some(blockedEventId =>
            blockerIsActive(blockedEventId, occurredEventIds, state.macro.monetaryStandard)
        );
    if (isBlocked) return false;

    const macro = state.macro;
    if (event.blockedByPolicy != null) {
        const policyDecisions = macro.policyDecisions ?? new Map();
        const hasPolicy = policyDecisions.size > 0 || (macro.policyOutcomeLedger?.size ?? 0) > 0;
        if (hasPolicy) {
            const blockedByPolicy = event.blockedByPolicy.some(
                b => getResolvedPolicyOutcome(macro, b.decisionId) === b.outcome
            );
            if (blockedByPolicy) return false;
        }
    }

    if (isBlockedByAchievedMilestones(event, state.macro.achievedMilestones)) return false;

    return true;
}

function applyCascadeEvent(state: GameState, eventId: string, rng: RandomNumberGenerator): void {
    if (eventId === 'bitcoin_standard') {
        triggerBitcoinStandardEvent(state, {
            conversionPriceMultiplier: getBitcoinStandardCascadeConversionMultiplier(state.macro),
            rng: () => rng.next(),
            effectRng: rng
        });
        return;
    }

    const event = findBlackSwanEvent(eventId);
    if (!event) return;
    const activeEvent = activateEvent(state, event, undefined, () => rng.next());
    const logType = event.id === 'singularity' || event.id.startsWith('btc_transition_') ? 'world_event' : 'black_swan';
    appendTriggeredEventToLog(state, event, logType);
    if (isMultiYearGradualEventId(event.id)) {
        applyGradualMultiYearActivationEffects(event, state, activeEvent);
    } else {
        applyPrimaryEffectsForEvent(event, state);
    }
    applySecondaryEffectsForEvent(event, state, activeEvent, rng);
    queueCascadeTriggers(event, state, rng);
    if (event.id === 'singularity') {
        state.macro.singularityReached = true;
    }
    if (event.id === 'humanity_wipeout' || event.id === 'nuclear_war_extinction') {
        state.macro.extinctionReached = true;
    }
}

/**
 * If the transition clock started (crisis approaching or gradual strategic commitment) but
 * `bitcoin_standard` did not (e.g. cascade skipped until `btc_quantum_proof` occurred), and
 * quantum proof has now occurred, queue `bitcoin_standard` so it can fire.
 */
function queueRecoveryBitcoinStandardCascade(state: GameState): void {
    if (state.macro.btcGradualRegime === 'hybrid_permanent') return;
    const occurred = state.macro.occurredEventIds ?? [];
    if (
        !occurred.includes('bitcoin_standard_approaching') &&
        !occurred.includes(BTC_TRANSITION_STRATEGIC_COMMITMENT_ID)
    ) {
        return;
    }
    if (occurred.includes('bitcoin_standard')) return;
    if (!occurred.includes('btc_quantum_proof')) return;

    const hasPending = (state.macro.pendingCascades ?? []).some(c => c.eventId === 'bitcoin_standard');
    if (hasPending) return;

    state.macro.pendingCascades = state.macro.pendingCascades ?? [];
    state.macro.pendingCascades.push({
        eventId: 'bitcoin_standard',
        triggerDate: new Date(state.currentDate)
    });
}

export function checkPendingCascades(state: GameState, rng: RandomNumberGenerator): void {
    queueRecoveryBitcoinStandardCascade(state);
    const dueCascades = takeDueCascades(state);
    for (const cascade of dueCascades) {
        if (!eventCanTriggerFromCascade(state, cascade.eventId)) continue;
        applyCascadeEvent(state, cascade.eventId, rng);
    }
}
