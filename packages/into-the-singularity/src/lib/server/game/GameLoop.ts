/**
 * Server-side game loop for Into the Singularity
 * Processes simulation ticks and updates game state
 */

import type { GameState } from '$lib/game/types';
import type { Company } from '$lib/game/types';
import { updateMarketPrices, decayStructuralRegimeShifts } from '$lib/game/market/MarketUpdater';
import { updateMacroEconomy, updateGlobalAIPopulation } from '$lib/game/macro/macroEconomy';
import { advanceGlobalTech, getMilestone } from '$lib/game/techTree/techTree';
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
    prunePolicyDecisions
} from '$lib/game/policy/policyQueue';
import {
    BTC_AVAILABLE_SUPPLY,
    EXTERNAL_BTC_HOLDING_FRACTION,
    STOCK_PRICE_WARNING_GRACE_PERIOD_DAYS
} from '$lib/game/constants/gameConstants';
import { SHARE_PRICE_WARNING_BASELINE_RATIO } from '$lib/game/constants/bitcoinConstants';
import { getDeflationAdjustedBaselineSharePriceForWarning } from '$lib/game/company/purchasingPower';

/**
 * Under Bitcoin standard, portfolio.bitcoin was merged into cash at transition.
 * Zero it for all companies so display and calculations never double-count or show inflated BTC.
 * Fixes old saves and any stray state.
 */
function ensureBitcoinStandardPortfolioSanity(state: GameState): void {
    if (state.macro.monetaryStandard !== 'bitcoin') return;
    for (const company of state.companies.values()) {
        if (company.status !== 'active') continue;
        if (company.portfolio && typeof company.portfolio === 'object' && (company.portfolio.bitcoin ?? 0) !== 0) {
            company.portfolio.bitcoin = 0;
        }
    }
}

/** Allocable BTC supply; no single company can hold/owe more than this under Bitcoin standard. */
function getAllocableSupply(state: GameState): number {
    const supply = state.macro.btcCirculatingSupply ?? BTC_AVAILABLE_SUPPLY;
    return supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
}

/**
 * Under Bitcoin standard, clamp company cash, credit and debt to allocable supply.
 * Fixes old saves where conversion did not run or data was left in fiat scale.
 * Valuation and net worth are not clamped; they are derived from the supply-anchored formula.
 */
function ensureBitcoinStandardFinancialSanity(state: GameState): void {
    if (state.macro.monetaryStandard !== 'bitcoin') return;
    const cap = getAllocableSupply(state);
    for (const company of state.companies.values()) {
        if (company.status !== 'active') continue;
        if (company.cash > cap) company.cash = cap;
        if ((company.creditLine ?? 0) > cap) company.creditLine = cap;
        if ((company.creditUsed ?? 0) > cap) company.creditUsed = cap;
        if ((company.totalDebt ?? 0) > cap) company.totalDebt = cap;
    }
}

function hasUnvotedQuestion(
    pendingPolicyQuestions: Array<{ resolved?: boolean; votes?: Map<string, unknown> | Record<string, unknown> }>,
    humanPlayerIds: Set<string>
): boolean {
    const unvoted = pendingPolicyQuestions.find(policyQuestion => {
        if (policyQuestion.resolved) return false;
        const votes = policyQuestion.votes;
        for (const playerId of humanPlayerIds) {
            const voted = votes instanceof Map ? votes.has(playerId) : votes != null && playerId in votes;
            if (!voted) return true;
        }
        return false;
    });
    return !!unvoted;
}

const SHARE_PRICE_WARNING_COOLDOWN_MS = 180 * 24 * 60 * 60 * 1000;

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
        const macro = this.state.macro;
        const pendingPolicyQuestions = macro.pendingPolicyQuestions;
        return hasUnvotedQuestion(pendingPolicyQuestions, humanPlayerIds);
    }

    private advanceMacroAndRecordSnapshot(): void {
        const macro = this.state.macro;
        const currentDate = this.state.currentDate;
        // Record initial snapshot (configured prices, e.g. BTC 80k) before first market update
        // so the chart starts at the intended starting price instead of day-1 post-update value.
        if (this.state.macroHistory.length === 0) {
            updateAssetPrices(this.state);
        }
        // Update asset prices before monetary transition so triggerBitcoinStandardEvent
        // always has a valid macro.assetPrices.bitcoin (MarketUpdater floors at 0.01).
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
            const hasEffects = milestoneInfo?.effects?.length;
            const ramifications = hasEffects
                ? ' Ramifications: may unlock new capabilities, expand addressable markets, or shift macro conditions.'
                : '';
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
                currentDate,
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

    private updateOneCompanyDaily(company: Company): void {
        const macro = this.state.macro;
        const isBitcoinStandard = macro.monetaryStandard === 'bitcoin';
        const baselineSharePrice = getDeflationAdjustedBaselineSharePriceForWarning(
            company,
            macro,
            this.state.currentDate
        );

        const tickCount = this.state.tickCount;
        const sharePriceStartOfDay = company.sharePrice;
        const nowMs = this.state.currentDate.getTime();
        const lastWarnedMs = this.broadcastState.lastSharePriceWarningDayByCompany.get(company.id);
        const cooldownExpired = lastWarnedMs == null || nowMs - lastWarnedMs >= SHARE_PRICE_WARNING_COOLDOWN_MS;

        if (
            tickCount >= STOCK_PRICE_WARNING_GRACE_PERIOD_DAYS &&
            company.status === 'active' &&
            cooldownExpired
        ) {
            let inDangerZone = false;
            let warningDesc = '';
            if (isBitcoinStandard) {
                inDangerZone =
                    baselineSharePrice > 0 &&
                    sharePriceStartOfDay < baselineSharePrice * SHARE_PRICE_WARNING_BASELINE_RATIO;
                warningDesc = `${company.name}'s stock has dropped to ${Math.round(SHARE_PRICE_WARNING_BASELINE_RATIO * 100)}% or less of its start-of-year level (current: ${sharePriceStartOfDay.toFixed(6)} BTC/share). Bankruptcy risk is imminent.`;
            } else {
                inDangerZone = sharePriceStartOfDay < 1;
                warningDesc = `${company.name}'s stock has dropped below $1 (current: $${sharePriceStartOfDay.toFixed(4)}). Bankruptcy risk is imminent.`;
            }
            if (inDangerZone) {
                appendEvent(this.state, {
                    id: uuidv4(),
                    type: 'share_price_warning',
                    timestamp: new Date(this.state.currentDate),
                    title: 'Stock Price Warning',
                    description: `${warningDesc} Consider stock buybacks, selling parts of the company, or reviewing expense allocations.`,
                    companyId: company.id,
                    companyName: company.name,
                    data: { sharePrice: sharePriceStartOfDay }
                });
                this.broadcastState.lastSharePriceWarningDayByCompany.set(company.id, nowMs);
            }
        }

        const previousPrice = this.broadcastState.previousSharePriceByCompany.get(company.id) ?? company.sharePrice;
        updateCompany(company, this.state, { previousSharePrice: previousPrice });
        const sharePrice = company.sharePrice;

        let shouldWarn = false;
        let warningDesc = '';
        if (tickCount >= STOCK_PRICE_WARNING_GRACE_PERIOD_DAYS && company.status !== 'bankrupt') {
            if (isBitcoinStandard) {
                shouldWarn =
                    baselineSharePrice > 0 &&
                    sharePrice < baselineSharePrice * SHARE_PRICE_WARNING_BASELINE_RATIO &&
                    previousPrice >= baselineSharePrice * SHARE_PRICE_WARNING_BASELINE_RATIO;
                warningDesc = `${company.name}'s stock has dropped to ${Math.round(SHARE_PRICE_WARNING_BASELINE_RATIO * 100)}% or less of its start-of-year level (current: ${sharePrice.toFixed(6)} BTC/share). Bankruptcy risk is imminent.`;
            } else {
                shouldWarn = previousPrice >= 1 && sharePrice < 0.99;
                warningDesc = `${company.name}'s stock has dropped below $1 (current: $${sharePrice.toFixed(4)}). Bankruptcy risk is imminent.`;
            }
            if (shouldWarn) {
                appendEvent(this.state, {
                    id: uuidv4(),
                    type: 'share_price_warning',
                    timestamp: new Date(this.state.currentDate),
                    title: 'Stock Price Warning',
                    description: `${warningDesc} Consider stock buybacks, selling parts of the company, or reviewing expense allocations.`,
                    companyId: company.id,
                    companyName: company.name,
                    data: { sharePrice }
                });
                this.broadcastState.lastSharePriceWarningDayByCompany.set(company.id, nowMs);
            }
        }
        this.broadcastState.previousSharePriceByCompany.set(company.id, company.sharePrice);
    }

    private updateCompaniesDaily(): void {
        const companies = this.state.companies;
        const companyValues = companies.values();
        for (const company of companyValues) {
            if (company.status === 'active') {
                this.updateOneCompanyDaily(company);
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
