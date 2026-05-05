/**
 * Server-side game loop for Into the Singularity
 * Processes simulation ticks and updates game state
 */

import type { RandomNumberGenerator } from 'multiplayer-framework/shared';
import type { GameState } from '$lib/game/types';
import { decayStructuralRegimeShifts } from '$lib/game/market/MarketUpdater';
import { BLACK_SWAN_EVENTS } from '$lib/game/events/eventCatalog';
import {
    resolvePendingPolicyQuestionsByRealtimeDeadline,
    prunePolicyDecisions,
    hasUnvotedPendingPolicy
} from '$lib/game/policy/policyQueue';
import { applyIndustrySafetyRegulatoryDrift } from '../lifecycle/industrySafetyRegulatoryDrift';
import { executeGameSimulationDay } from './gameLoopDayPhases';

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
    processDayTick(humanPlayerIds: Set<string> | undefined, simulationRng: RandomNumberGenerator): void {
        this.ensurePolicyState();
        if (this.maybePauseForPendingPolicy(humanPlayerIds)) return;

        executeGameSimulationDay({
            state: this.state,
            broadcastState: this.broadcastState,
            ensurePolicyState: () => this.ensurePolicyState(),
            simulationRng,
            runYearlyOnJanFirst: () => this.processYearlyUpdates()
        });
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
    resolvePolicyVoteTimeouts(
        nowMs: number,
        humanPlayerIds: Set<string>,
        simulationRng: RandomNumberGenerator
    ): boolean {
        this.ensurePolicyState();
        return resolvePendingPolicyQuestionsByRealtimeDeadline(
            this.state,
            humanPlayerIds,
            nowMs,
            simulationRng
        );
    }

    /**
     * Get current game state
     */
    getState(): GameState {
        return this.state;
    }
}
