import { v4 as uuidv4 } from 'uuid';
import { appendEvent } from '$lib/game/utils/eventLogUtils';
import { updateMarketPrices } from '$lib/game/market/MarketUpdater';
import { updateMacroEconomy, updateGlobalAIPopulation } from '$lib/game/macro/macroEconomy';
import { wouldTransitionToBitcoin } from '$lib/game/macro/indicators/monetaryTransition';
import { hasBitcoinTransitionClockStarted } from '$lib/game/macro/bitcoinTransitionPath';
import {
    triggerBitcoinTransitionClock,
    processBlackSwanEvents,
    triggerSingularityNearEvent
} from '$lib/game/events/EventProcessor';
import { recordSnapshot, updateAssetPrices, updateLastSnapshotAfterEvents } from '../macro/MacroHistoryManager';
import {
    advanceGlobalTech,
    getMilestone,
    getMilestoneRamifications,
    TECH_MILESTONES
} from '$lib/game/techTree/techTree';
import { queuePolicyQuestionsForMilestone } from '$lib/game/policy/policyQueue';
import { rollPolicyNarrativesForNewMilestone } from '$lib/game/policy/policyNarrativeRolls';
import type { GameState } from '$lib/game/types';
import {
    buildMultiplierEventLinesFromEventEffects,
    buildMultiplierEventLinesFromTechEffects
} from '$lib/game/macro/multiplierFeedback';

type EnsurePolicyStateFn = () => void;

export function advanceMacroAndRecordSnapshot(state: GameState, ensurePolicyState: EnsurePolicyStateFn): void {
    const macro = state.macro;
    if (state.macroHistory.length === 0) {
        updateAssetPrices(state);
        return;
    }
    updateMarketPrices(macro, state.currentDate);
    updateMacroEconomy(macro, state);
    if (wouldTransitionToBitcoin(macro) && !hasBitcoinTransitionClockStarted(macro)) {
        triggerBitcoinTransitionClock(state);
    }
    recordSnapshot(state);
    processBlackSwanAndTechMilestones(state, ensurePolicyState);
    updateAssetPrices(state);
}

function processBlackSwanAndTechMilestones(state: GameState, ensurePolicyState: EnsurePolicyStateFn): void {
    const newBlackSwanEvents = processBlackSwanEvents(state);
    if (newBlackSwanEvents.length === 0) {
        updateAssetPrices(state);
    } else {
        appendBlackSwanEventsToState(state, newBlackSwanEvents);
    }
    updateLastSnapshotAfterEvents(state);
    if (newBlackSwanEvents.some(event => event.id === 'humanity_wipeout' || event.id === 'nuclear_war_extinction')) {
        state.macro.extinctionReached = true;
    }
    const previousMilestones = [...state.macro.achievedMilestones];
    // Use tickCount (days processed), not calendar diff from config.startDate — saved/merged state can
    // have startDate === currentDate or bad dates, which kept simulationDayIndex at 0 and blocked milestones.
    const milestoneCatalog = state.techMilestones.length > 0 ? state.techMilestones : TECH_MILESTONES;
    advanceGlobalTech(state.macro, state.currentDate, milestoneCatalog, state.tickCount);
    const newlyAdded = state.macro.achievedMilestones.filter(milestone => !previousMilestones.includes(milestone));
    const newMilestones = [...new Set(newlyAdded)];
    appendTechMilestoneEvents(state, newMilestones, ensurePolicyState);
    maybeTriggerSingularityNearEvent(state);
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
    updateAssetPrices(state);
}

function appendTechMilestoneEvents(
    state: GameState,
    newMilestones: string[],
    ensurePolicyState: EnsurePolicyStateFn
): void {
    const isFirstTick = state.tickCount === 0;
    for (const milestone of newMilestones) {
        const milestoneInfo = getMilestone(milestone);
        const title = milestoneInfo?.name ?? milestone;
        const description = milestoneInfo?.description ?? `Global tech milestone "${title}" has been achieved.`;
        const ramifications = milestoneInfo ? getMilestoneRamifications(milestoneInfo) : '';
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
                description: description + ramifications,
                data: { milestone, multiplierEffects: multiplierEffects.length ? multiplierEffects : undefined }
            });
        }
        ensurePolicyState();
        queuePolicyQuestionsForMilestone(state.macro, milestone, Date.now(), state.config.policyVoteTimeoutMs, state);
        rollPolicyNarrativesForNewMilestone(state, milestone);
    }
}

function maybeTriggerSingularityNearEvent(state: GameState): void {
    const scheduled = state.macro.singularityEventScheduledFor;
    if (!state.macro.achievedMilestones.includes('singularity') || !scheduled) return;
    if (state.currentDate.getTime() < scheduled.getTime()) return;
    triggerSingularityNearEvent(state);
    delete state.macro.singularityEventScheduledFor;
}
