import { v4 as uuidv4 } from 'uuid';
import type { RandomNumberGenerator } from 'multiplayer-framework/shared';
import { appendEvent } from '#lib/game/utils/eventLogUtils.js';
import { updateMarketPrices } from '#lib/game/market/MarketUpdater.js';
import { updateMacroEconomy, updateGlobalAIPopulation } from '#lib/game/macro/macroEconomy.js';
import { refreshBitcoinSupplyLedgerInMacro } from '#lib/game/macro/runtime/updateCadence.js';
import { wouldTransitionToBitcoin } from '#lib/game/macro/indicators/monetaryTransition.js';
import { hasBitcoinTransitionClockStarted } from '#lib/game/macro/bitcoinTransitionPath.js';
import {
    triggerBitcoinTransitionClock,
    processBlackSwanEvents,
    triggerSingularityNearEvent
} from '#lib/game/events/EventProcessor.js';
import {
    recordSnapshot,
    ensureMacroHistoryHasEntry,
    updateLastSnapshotAfterEvents
} from '#lib/game/macro/MacroHistoryManager.js';
import {
    advanceGlobalTech,
    getMilestone,
    descriptionWithMilestoneRamifications,
    TECH_MILESTONES
} from '#lib/game/techTree/techTree.js';
import {
    prunePendingPolicyQuestionsByMacroGate,
    queuePolicyQuestionsForMilestone,
    requeuePolicyQuestionsFromAchievedMilestones
} from '#lib/game/policy/policyQueue.js';
import { rollPolicyNarrativesForNewMilestone } from '#lib/game/policy/policyNarrativeRolls.js';
import type { GameState } from '#lib/game/types.js';
import { deserializeDate } from '#lib/game/utils/serializationUtils.js';
import {
    buildMultiplierEventLinesFromEventEffects,
    buildMultiplierEventLinesFromTechEffects
} from '#lib/game/macro/multiplierFeedback.js';

/**
 * One-shot daily macro pipeline:
 *   1. Bootstrap a macro-history entry on cold start (no other work runs that tick).
 *   2. Advance markets and macro indicators.
 *   3. Trigger the bitcoin transition clock if newly eligible.
 *   4. Record the daily macro snapshot.
 *   5. Apply black-swan events, tech milestones, policy queueing, and the AI population slice.
 *
 * Asset-price reconciliation is handled by `recordSnapshot` and `updateLastSnapshotAfterEvents`;
 * we no longer call the bootstrap helper repeatedly along the pipeline because once history is
 * non-empty it is a no-op.
 */
export function advanceMacroAndRecordSnapshot(state: GameState, simulationRng: RandomNumberGenerator): void {
    if (state.macroHistory.length === 0) {
        ensureMacroHistoryHasEntry(state);
        return;
    }
    const macro = state.macro;
    const fiatConfidenceBeforeMacro = macro.fiatConfidence;
    refreshBitcoinSupplyLedgerInMacro(macro, state);
    updateMarketPrices(macro, deserializeDate(state.currentDate), state);
    updateMacroEconomy(macro, state);
    prunePendingPolicyQuestionsByMacroGate(macro);
    if (fiatConfidenceBeforeMacro >= 50 && macro.fiatConfidence < 50) {
        requeuePolicyQuestionsFromAchievedMilestones(
            macro,
            Date.now(),
            state.config.policyVoteTimeoutMs,
            state,
            simulationRng
        );
    }
    if (wouldTransitionToBitcoin(macro) && !hasBitcoinTransitionClockStarted(macro)) {
        triggerBitcoinTransitionClock(state, simulationRng);
    }
    recordSnapshot(state);
    processBlackSwanAndTechMilestones(state, simulationRng);
}

function processBlackSwanAndTechMilestones(state: GameState, simulationRng: RandomNumberGenerator): void {
    const newBlackSwanEvents = processBlackSwanEvents(state, simulationRng);
    if (newBlackSwanEvents.length > 0) {
        appendBlackSwanEventsToState(state, newBlackSwanEvents);
    }
    updateLastSnapshotAfterEvents(state);
    if (newBlackSwanEvents.some(event => event.id === 'humanity_wipeout' || event.id === 'nuclear_war_extinction')) {
        state.macro.extinctionReached = true;
    }
    const previousMilestones = [...state.macro.achievedMilestones];
    const milestoneCatalog = state.techMilestones.length > 0 ? state.techMilestones : TECH_MILESTONES;
    advanceGlobalTech(state.macro, state.currentDate, milestoneCatalog, state.tickCount);
    const newlyAdded = state.macro.achievedMilestones.filter(milestone => !previousMilestones.includes(milestone));
    const newMilestones = [...new Set(newlyAdded)];
    appendTechMilestoneEvents(state, newMilestones, simulationRng);
    maybeTriggerSingularityNearEvent(state, simulationRng);
    updateGlobalAIPopulation(state.macro, state.currentDate.getFullYear());
}

function appendBlackSwanEventsToState(
    state: GameState,
    newBlackSwanEvents: ReturnType<typeof processBlackSwanEvents>
): void {
    for (const event of newBlackSwanEvents) {
        const multiplierEffects = buildMultiplierEventLinesFromEventEffects(event.appliedEffects);
        appendEvent(state, {
            id: uuidv4(),
            type: 'black_swan',
            timestamp: new Date(state.currentDate),
            title: event.name,
            description: event.description,
            severity: event.severity,
            isGood: event.isGood ?? false,
            data: { eventId: event.id, multiplierEffects: multiplierEffects.length ? multiplierEffects : undefined }
        });
    }
    updateLastSnapshotAfterEvents(state);
}

function appendTechMilestoneEvents(
    state: GameState,
    newMilestones: string[],
    simulationRng: RandomNumberGenerator
): void {
    const isFirstTick = state.tickCount === 0;
    for (const milestone of newMilestones) {
        const milestoneInfo = getMilestone(milestone);
        const title = milestoneInfo?.name ?? milestone;
        const description = milestoneInfo?.description ?? `Global tech milestone "${title}" has been achieved.`;
        const eventDescription = milestoneInfo
            ? descriptionWithMilestoneRamifications(description, milestoneInfo)
            : description;
        const alreadyLogged = state.eventLog.some(
            e => e.type === 'tech_unlock' && (e.data as { milestone?: string })?.milestone === milestone
        );
        if (!isFirstTick && !alreadyLogged) {
            const multiplierEffects = milestoneInfo
                ? buildMultiplierEventLinesFromTechEffects(milestoneInfo.effects)
                : [];
            appendEvent(state, {
                id: uuidv4(),
                type: 'tech_unlock',
                timestamp: new Date(state.currentDate),
                title,
                description: eventDescription,
                data: { milestone, multiplierEffects: multiplierEffects.length ? multiplierEffects : undefined }
            });
        }
        queuePolicyQuestionsForMilestone(
            state.macro,
            milestone,
            Date.now(),
            state.config.policyVoteTimeoutMs,
            state,
            simulationRng
        );
        rollPolicyNarrativesForNewMilestone(state, milestone, simulationRng);
    }
}

function maybeTriggerSingularityNearEvent(state: GameState, simulationRng: RandomNumberGenerator): void {
    const scheduled = state.macro.singularityEventScheduledFor;
    if (!state.macro.achievedMilestones.includes('singularity') || !scheduled) return;
    if (state.currentDate.getTime() < scheduled.getTime()) return;
    triggerSingularityNearEvent(state, simulationRng);
    delete state.macro.singularityEventScheduledFor;
}
