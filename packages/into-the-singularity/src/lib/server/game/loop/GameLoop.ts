/**
 * Server-side game loop for Into the Singularity
 * Processes simulation ticks and updates game state
 */

import type { GameState } from '$lib/game/types';
import { decayStructuralRegimeShifts } from '$lib/game/market/MarketUpdater';
import { BLACK_SWAN_EVENTS } from '$lib/game/events/eventCatalog';
import { getDayOfYear } from '$lib/game/utils/dateUtils';
import { processWeeklyUpdates } from '../weekly/WeeklyUpdateProcessor';
import { updateGlobalPopulation } from '$lib/game/macro/macroPopulation';
import { generatePeriodicEvents } from './EventGenerator';
import {
    resolvePendingPolicyQuestionsByRealtimeDeadline,
    prunePolicyDecisions,
    hasUnvotedPendingPolicy
} from '$lib/game/policy/policyQueue';
import { ensureBitcoinStandardPortfolioSanity, ensureBitcoinStandardFinancialSanity } from './bitcoinStandardSanity';
import { updateCompaniesDaily } from './gameLoopDailyCompanies';
import { advanceMacroAndRecordSnapshot } from './gameLoopMacroAndEvents';
import { applyIndustrySafetyRegulatoryDrift } from '../lifecycle/industrySafetyRegulatoryDrift';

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
        advanceMacroAndRecordSnapshot(this.state, () => this.ensurePolicyState());
        updateCompaniesDaily(this.state, this.broadcastState);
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
        applyIndustrySafetyRegulatoryDrift(this.state);
    }

    /**
     * Ensure policy state structures exist (backward compatibility)
     */
    private ensurePolicyState(): void {
        const macro = this.state.macro;
        if (!macro.policyDecisions) {
            macro.policyDecisions = new Map();
        }
        if (!macro.policyOutcomeLedger) {
            macro.policyOutcomeLedger = new Map();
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
