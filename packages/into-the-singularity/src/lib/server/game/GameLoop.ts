/**
 * Server-side game loop for Into the Singularity
 * Processes simulation ticks and updates game state
 */

import type { GameState } from '$lib/game/types';
import type { Company } from '$lib/game/types';
import { updateMarketPrices, decayStructuralRegimeShifts } from '$lib/game/market/MarketUpdater';
import { updateMacroEconomy, updateGlobalAIPopulation } from '$lib/game/macro/macroEconomy';
import { advanceGlobalTech, getMilestone, getMilestoneRamifications } from '$lib/game/techTree/techTree';
import {
    processBlackSwanEvents,
    triggerBitcoinStandardApproachingEvent,
    triggerSingularityNearEvent
} from '$lib/game/events/EventProcessor';
import { wouldTransitionToBitcoin } from '$lib/game/macro/indicators/monetaryTransition';
import { BLACK_SWAN_EVENTS } from '$lib/game/events/eventCatalog';
import { appendEvent } from '$lib/game/utils/eventLogUtils';
import { v4 as uuidv4 } from 'uuid';
import { getDayOfYear } from '$lib/game/utils/dateUtils';
import { recordSnapshot, updateAssetPrices, updateLastSnapshotAfterEvents } from './MacroHistoryManager';
import { updateCompany } from './CompanyUpdater';
import { processWeeklyUpdates } from './WeeklyUpdateProcessor';
import { updateGlobalPopulation } from '$lib/game/macro/macroPopulation';
import { generatePeriodicEvents } from './EventGenerator';
import {
    queuePolicyQuestionsForMilestone,
    resolvePendingPolicyQuestionsByRealtimeDeadline,
    prunePolicyDecisions,
    hasUnvotedPendingPolicy
} from '$lib/game/policy/policyQueue';
import { ensureBitcoinStandardPortfolioSanity, ensureBitcoinStandardFinancialSanity } from './bitcoinStandardSanity';
import { getDeflationAdjustedBaselineSharePriceForWarning } from '$lib/game/company/purchasingPower';
import {
    wouldCompanyEmitSharePriceWarning,
    appendSummarySharePriceWarning,
    isSharePriceWarningOnCooldown
} from './sharePriceWarnings';

export interface GameLoopBroadcastState {
    lastBroadcastTime: number;
    readonly BROADCAST_INTERVAL_MS: number;
    previousSharePriceByCompany: Map<string, number>;
    lastSharePriceWarningDayByCompany: Map<string, number>;
}

export class GameLoop {
    private readonly state: GameState;
    private readonly broadcastState: GameLoopBroadcastState;

    constructor(state: GameState) {
        this.state = state;
        const previousSharePriceByCompany = new Map<string, number>();
        const companies = state.companies;
        const companyValues = companies.values();
        for (const company of companyValues) {
            previousSharePriceByCompany.set(company.id, company.sharePrice);
        }
        this.broadcastState = {
            lastBroadcastTime: Date.now(),
            BROADCAST_INTERVAL_MS: 5000,
            previousSharePriceByCompany,
            lastSharePriceWarningDayByCompany: new Map()
        };
        if (this.state.events.length === 0) {
            this.state.events = BLACK_SWAN_EVENTS;
        }
    }

    /**
     * Process a single game day tick
     * @param humanPlayerIds Optional set of human player IDs for policy resolution
     */
    processDayTick(humanPlayerIds?: Set<string>): void {
        this.ensurePolicyState();
        if (this.maybePauseForPendingPolicy(humanPlayerIds)) return;

        ensureBitcoinStandardPortfolioSanity(this.state);
        ensureBitcoinStandardFinancialSanity(this.state);
        this.advanceMacroAndRecordSnapshot();
        this.updateCompaniesDaily();
        generatePeriodicEvents(this.state);

        const currentDate = this.state.currentDate;
        const dayOfWeek = currentDate.getDay();
        if (dayOfWeek === 0) {
            processWeeklyUpdates(this.state);
            const macro = this.state.macro;
            updateGlobalPopulation(macro, currentDate);
        }
        const dayOfYear = getDayOfYear(currentDate);
        if (dayOfYear === 1) {
            this.processYearlyUpdates();
        }

        const nextDate = new Date(currentDate);
        const currentDay = nextDate.getDate();
        nextDate.setDate(currentDay + 1);
        this.state.currentDate = nextDate;
        this.state.tickCount++;
    }

    /** Returns true if time should be paused (pending policy votes). */
    private maybePauseForPendingPolicy(humanPlayerIds?: Set<string>): boolean {
        if (!humanPlayerIds || humanPlayerIds.size === 0) return false;
        return hasUnvotedPendingPolicy(this.state.macro, humanPlayerIds);
    }

    private advanceMacroAndRecordSnapshot(): void {
        const macro = this.state.macro;
        const currentDate = this.state.currentDate;

        if (this.state.macroHistory.length === 0) {
            updateAssetPrices(this.state);
            return;
        }

        updateMarketPrices(macro, currentDate);
        const oldStandard = macro.monetaryStandard;
        updateMacroEconomy(macro, this.state);
        if (
            wouldTransitionToBitcoin(macro) &&
            !(macro.occurredEventIds ?? []).includes('bitcoin_standard_approaching')
        ) {
            triggerBitcoinStandardApproachingEvent(this.state);
        }
        recordSnapshot(this.state);
        // Process black swan and tech milestones so event-driven price drops are applied
        // and visible on charts; updateLastSnapshotAfterEvents refreshes the last entry.
        this.processBlackSwanAndTechMilestones();
        updateAssetPrices(this.state);
    }

    private appendBlackSwanEventsToState(newBlackSwanEvents: ReturnType<typeof processBlackSwanEvents>): void {
        for (const event of newBlackSwanEvents) {
            appendEvent(this.state, {
                id: uuidv4(),
                type: 'black_swan',
                timestamp: new Date(this.state.currentDate),
                title: event.name,
                description: event.description,
                severity: event.severity,
                isGood: event.isGood ?? false,
                data: { eventId: event.id }
            });
        }
        updateLastSnapshotAfterEvents(this.state);
        updateAssetPrices(this.state);
    }

    private appendTechMilestoneEvents(previousMilestones: string[], newMilestones: string[]): void {
        const macro = this.state.macro;
        const currentDate = this.state.currentDate;
        const config = this.state.config;
        const isFirstTick = this.state.tickCount === 0;
        for (const milestone of newMilestones) {
            const milestoneInfo = getMilestone(milestone);
            const title = milestoneInfo?.name ?? milestone;
            const baseDesc = milestoneInfo?.description ?? `Global tech milestone "${title}" has been achieved.`;
            const ramifications = milestoneInfo ? getMilestoneRamifications(milestoneInfo) : '';
            if (!isFirstTick) {
                appendEvent(this.state, {
                    id: uuidv4(),
                    type: 'tech_unlock',
                    timestamp: new Date(currentDate),
                    title,
                    description: baseDesc + ramifications,
                    data: { milestone }
                });
            }
            this.ensurePolicyState();
            queuePolicyQuestionsForMilestone(
                macro,
                milestone,
                Date.now(),
                config.policyVoteTimeoutMs
            );
        }
    }

    private maybeTriggerSingularityNearEvent(): void {
        const macro = this.state.macro;
        const achievedMilestones = macro.achievedMilestones;
        const scheduled = macro.singularityEventScheduledFor;
        if (!achievedMilestones.includes('singularity') || !scheduled) return;
        const currentTime = this.state.currentDate.getTime();
        const scheduledTime = scheduled.getTime();
        if (currentTime < scheduledTime) return;
        triggerSingularityNearEvent(this.state);
        delete macro.singularityEventScheduledFor;
    }

    private processBlackSwanAndTechMilestones(): void {
        const newBlackSwanEvents = processBlackSwanEvents(this.state);
        if (newBlackSwanEvents.length > 0) {
            this.appendBlackSwanEventsToState(newBlackSwanEvents);
        } else {
            updateAssetPrices(this.state);
        }
        // Always update macro history so charts reflect event-driven price moves (e.g. bitcoin quantum
        // crack -99%). Needed for both direct and cascade-triggered events; appendBlackSwanEventsToState
        // also calls this when events fire, but calling unconditionally ensures we never miss updates.
        updateLastSnapshotAfterEvents(this.state);
        const hasExtinction = newBlackSwanEvents.some(
            e => e.id === 'humanity_wipeout' || e.id === 'nuclear_war_extinction'
        );
        if (hasExtinction) {
            this.state.macro.extinctionReached = true;
        }

        const macro = this.state.macro;
        const previousMilestones = [...macro.achievedMilestones];
        const currentDate = this.state.currentDate;
        advanceGlobalTech(macro, currentDate);
        const achievedMilestones = macro.achievedMilestones;
        const newMilestones = achievedMilestones.filter(m => !previousMilestones.includes(m));
        this.appendTechMilestoneEvents(previousMilestones, newMilestones);
        this.maybeTriggerSingularityNearEvent();

        const gameYear = currentDate.getFullYear();
        updateGlobalAIPopulation(macro, gameYear);
    }

    private updateCompaniesDaily(): void {
        const macro = this.state.macro;
        const isBitcoinStandard = macro.monetaryStandard === 'bitcoin';
        const tickCount = this.state.tickCount;
        const nowMs = this.state.currentDate.getTime();
        const lastWarnedByCompany = this.broadcastState.lastSharePriceWarningDayByCompany;
        const pendingWarnings: Array<{
            company: Company;
            sharePriceStartOfDay: number;
            previousPrice: number;
            sharePrice: number;
            baselineSharePrice: number;
        }> = [];

        const companies = this.state.companies;
        const companyValues = companies.values();
        for (const company of companyValues) {
            if (company.status !== 'active') continue;
            const baselineSharePrice = getDeflationAdjustedBaselineSharePriceForWarning(
                company,
                macro,
                this.state.currentDate
            );
            const sharePriceStartOfDay = company.sharePrice;
            const previousPrice =
                this.broadcastState.previousSharePriceByCompany.get(company.id) ?? company.sharePrice;
            updateCompany(company, this.state, { previousSharePrice: previousPrice });
            const sharePrice = company.sharePrice;
            this.broadcastState.previousSharePriceByCompany.set(company.id, company.sharePrice);

            if (
                wouldCompanyEmitSharePriceWarning(
                    company,
                    tickCount,
                    sharePriceStartOfDay,
                    previousPrice,
                    sharePrice,
                    baselineSharePrice,
                    isBitcoinStandard,
                    nowMs,
                    lastWarnedByCompany
                )
            ) {
                pendingWarnings.push({
                    company,
                    sharePriceStartOfDay,
                    previousPrice,
                    sharePrice,
                    baselineSharePrice
                });
            }
        }

        if (
            pendingWarnings.length >= 1 &&
            !isSharePriceWarningOnCooldown(this.state.eventLog ?? [], nowMs)
        ) {
            appendSummarySharePriceWarning(
                this.state,
                pendingWarnings.map(p => p.company)
            );
            for (const p of pendingWarnings) {
                lastWarnedByCompany.set(p.company.id, nowMs);
            }
        }
    }

    /**
     * Check if we should broadcast state update
     */
    shouldBroadcast(): boolean {
        const now = Date.now();
        const broadcast = this.broadcastState;
        if (now - broadcast.lastBroadcastTime >= broadcast.BROADCAST_INTERVAL_MS) {
            broadcast.lastBroadcastTime = now;
            return true;
        }
        return false;
    }

    private updateMacroYearsAndDecay(): void {
        const macro = this.state.macro;
        macro.yearsElapsed++;
        decayStructuralRegimeShifts(macro);
        prunePolicyDecisions(macro);
    }

    private storeValuationAtStartOfYear(): void {
        const companies = this.state.companies;
        const companyValues = companies.values();
        for (const company of companyValues) {
            if (company.status === 'active') {
                company.valuationAtStartOfYear = company.valuation;
            }
        }
    }

    /**
     * Process yearly updates
     */
    private processYearlyUpdates(): void {
        this.updateMacroYearsAndDecay();
        this.storeValuationAtStartOfYear();
    }

    /**
     * Ensure policy state structures exist (backward compatibility)
     */
    private ensurePolicyState(): void {
        const macro = this.state.macro;
        if (!macro.policyDecisions) {
            macro.policyDecisions = new Map();
        }
        if (!macro.pendingPolicyQuestions) {
            macro.pendingPolicyQuestions = [];
        }
    }

    /**
     * Resolve pending policy questions whose real-time vote deadline has passed or all humans have voted
     */
    resolvePolicyVoteTimeouts(nowMs: number, humanPlayerIds: Set<string>): boolean {
        this.ensurePolicyState();
        return resolvePendingPolicyQuestionsByRealtimeDeadline(this.state, humanPlayerIds, nowMs);
    }

    /**
     * Get current game state
     */
    getState(): GameState {
        return this.state;
    }
}
