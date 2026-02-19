/**
 * Server-side game loop for Into the Singularity
 * Processes simulation ticks and updates game state
 */

import type { GameState, GameEvent } from '$lib/game/types';
import { updateMarketPrices, decayStructuralRegimeShifts } from '$lib/game/market/MarketUpdater';
import { updateMacroEconomy, updateGlobalAIPopulation } from '$lib/game/macro/macroEconomy';
import { advanceGlobalTech, getMilestone } from '$lib/game/techTree/techTree';
import { processBlackSwanEvents } from '$lib/game/events/EventProcessor';
import { BLACK_SWAN_EVENTS } from '$lib/game/events/eventCatalog';
import { appendEvent } from '$lib/game/utils/eventLogUtils';
import { logger } from 'multiplayer-framework/shared';
import { v4 as uuidv4 } from 'uuid';
import { recordSnapshot, updateAssetPrices } from './MacroHistoryManager';
import { updateCompany } from './CompanyUpdater';
import { processWeeklyUpdates } from './WeeklyUpdateProcessor';
import { updateGlobalPopulation } from '$lib/game/macro/macroPopulation';
import { processCompanyEvents, generatePeriodicEvents } from './EventGenerator';
import {
    queuePolicyQuestionsForMilestone,
    resolvePendingPolicyQuestionsByRealtimeDeadline,
    prunePolicyDecisions
} from '$lib/game/policy/policyQueue';
import { formatEmployeeCount } from '$lib/game/utils/companyUtils';

export class GameLoop {
    private state: GameState;
    private lastBroadcastTime: number = 0;
    private readonly BROADCAST_INTERVAL_MS = 2000; // Broadcast every 2 seconds
    private companyMetrics: Map<string, { productQuality: number; brandStrength: number }> = new Map();
    private previousSharePriceByCompany: Map<string, number> = new Map();

    constructor(state: GameState) {
        this.state = state;
        this.lastBroadcastTime = Date.now();
        // Initialize events list if empty (restore from catalog if missing from deserialization)
        if (this.state.events.length === 0) {
            this.state.events = BLACK_SWAN_EVENTS;
        }
        // Initialize company metrics tracking
        for (const company of state.companies.values()) {
            this.companyMetrics.set(company.id, {
                productQuality: company.productQuality,
                brandStrength: company.brandStrength
            });
        }
        // Initialize workforce snapshots for employee_change events (enables first-year report)
        if (!this.state.workforceSnapshots) {
            this.state.workforceSnapshots = {};
        }
        for (const company of state.companies.values()) {
            if (company.status === 'active' && !this.state.workforceSnapshots[company.id]) {
                const aiTotal =
                    company.aiEmployees.assistants +
                    company.aiEmployees.workers +
                    company.aiEmployees.managers +
                    company.aiEmployees.executives;
                this.state.workforceSnapshots[company.id] = {
                    human: company.humanEmployees,
                    ai: aiTotal
                };
            }
            this.previousSharePriceByCompany.set(company.id, company.sharePrice);
        }
    }

    /**
     * Process a single game day tick
     * @param humanPlayerIds Optional set of human player IDs for policy resolution
     */
    processDayTick(humanPlayerIds?: Set<string>): void {
        // Pause game time when there are pending policy questions awaiting human votes
        // (At high time rates, 14 game days can pass in ~1.4 sec, so players never see the modal)
        this.ensurePolicyState();
        const hasHumans = humanPlayerIds && humanPlayerIds.size > 0;
        if (hasHumans) {
            const unvoted = this.state.macro.pendingPolicyQuestions.find(pq => {
                if (pq.resolved) return false;
                for (const pid of humanPlayerIds!) {
                    const voted = pq.votes instanceof Map ? pq.votes.has(pid) : pid in (pq.votes || {});
                    if (!voted) return true;
                }
                return false;
            });
            if (unvoted) {
                logger.debug(
                    `[GameLoop] Pausing game time - pending policy question "${unvoted.question.id}" awaits votes`
                );
                return;
            }
        }

        // 1. Update macro economy (may trigger events)
        const previousInterestRate = this.state.macro.interestRate;
        updateMacroEconomy(this.state.macro, this.state);

        // Check for interest rate change and log event
        if (Math.abs(this.state.macro.interestRate - previousInterestRate) > 0.001) {
            const oldPct = (previousInterestRate * 100).toFixed(2);
            const newPct = (this.state.macro.interestRate * 100).toFixed(2);
            const isIncrease = this.state.macro.interestRate > previousInterestRate;
            appendEvent(this.state, {
                id: uuidv4(),
                type: 'fed_rate_change',
                timestamp: new Date(this.state.currentDate),
                title: `Federal Reserve changes interest rate from ${oldPct}% to ${newPct}%`,
                description: isIncrease
                    ? 'This makes borrowing more restrictive.'
                    : 'This makes borrowing more accommodative.',
                data: { oldRate: previousInterestRate, newRate: this.state.macro.interestRate }
            });
        }

        // Record macro history snapshot
        recordSnapshot(this.state);

        // 2. Update market prices (normal daily market movement)
        updateMarketPrices(this.state.macro, this.state.currentDate);

        // Update asset prices in history
        updateAssetPrices(this.state);

        // 3. Process black swan events (apply price effects after market update so they persist)
        const newBlackSwanEvents = processBlackSwanEvents(this.state);
        if (newBlackSwanEvents.length > 0) {
            logger.debug(`[GameLoop] ${newBlackSwanEvents.length} new black swan events triggered`);
            for (const event of newBlackSwanEvents) {
                appendEvent(this.state, {
                    id: uuidv4(),
                    type: 'black_swan',
                    timestamp: new Date(this.state.currentDate),
                    title: event.name,
                    description: event.description,
                    severity: event.severity,
                    data: { eventId: event.id }
                });
            }
            // Update asset prices in history again after event effects
            updateAssetPrices(this.state);
        }

        // If a humanity wipeout or nuclear war extinction event triggers, mark game as ended.
        if (newBlackSwanEvents.some(e => e.id === 'humanity_wipeout' || e.id === 'nuclear_war_extinction')) {
            this.state.macro.singularityReached = true;
        }

        // 4. Advance global tech (may trigger tech unlock events)
        const previousMilestones = [...this.state.macro.achievedMilestones];
        advanceGlobalTech(this.state.macro, this.state.currentDate);
        const newMilestones = this.state.macro.achievedMilestones.filter(m => !previousMilestones.includes(m));
        for (const milestone of newMilestones) {
            const m = getMilestone(milestone);
            const title = m?.name ?? milestone;
            const baseDesc = m?.description ?? `Global tech milestone "${title}" has been achieved.`;
            const ramifications = m?.effects?.length
                ? ' Ramifications: may unlock new capabilities, expand addressable markets, or shift macro conditions.'
                : '';
            const description = baseDesc + ramifications;
            appendEvent(this.state, {
                id: uuidv4(),
                type: 'tech_unlock',
                timestamp: new Date(this.state.currentDate),
                title,
                description,
                data: { milestone }
            });
            // Queue policy questions for the new milestone
            this.ensurePolicyState();
            queuePolicyQuestionsForMilestone(this.state.macro, milestone, this.state.currentDate, Date.now());
            logger.debug(`[GameLoop] Milestone "${milestone}" achieved`);
        }

        // 5. Update global AI population
        const gameYear = this.state.currentDate.getFullYear();
        updateGlobalAIPopulation(this.state.macro, gameYear);

        // 6. Update each company (may trigger company events)
        // Share price warning threshold: 0.99 to avoid floating-point false positives (e.g. 0.999999)
        const SHARE_PRICE_WARNING_THRESHOLD = 0.99;
        const GRACE_PERIOD_DAYS = 7; // Skip warning in first week while valuation model settles
        for (const company of this.state.companies.values()) {
            if (company.status === 'active') {
                const prevPrice = this.previousSharePriceByCompany.get(company.id) ?? company.sharePrice;
                updateCompany(company, this.state);
                processCompanyEvents(company, this.state, this.companyMetrics);
                if (
                    this.state.tickCount >= GRACE_PERIOD_DAYS &&
                    prevPrice >= 1 &&
                    company.sharePrice < SHARE_PRICE_WARNING_THRESHOLD
                ) {
                    appendEvent(this.state, {
                        id: uuidv4(),
                        type: 'share_price_warning',
                        timestamp: new Date(this.state.currentDate),
                        title: 'Stock Price Warning',
                        description: `${company.name}'s stock has dropped below $1 (current: $${company.sharePrice.toFixed(4)}). Bankruptcy risk is imminent. Consider stock buybacks, selling parts of the company, or reviewing expense allocations.`,
                        companyId: company.id,
                        companyName: company.name,
                        data: { sharePrice: company.sharePrice }
                    });
                }
                this.previousSharePriceByCompany.set(company.id, company.sharePrice);
            }
        }

        // 7. Generate periodic events (unemployment releases, world events)
        generatePeriodicEvents(this.state);

        // 8. Check for weekly boundary
        const dayOfWeek = this.state.currentDate.getDay();
        if (dayOfWeek === 0) {
            // Sunday = start of week
            processWeeklyUpdates(this.state);
            updateGlobalPopulation(this.state.macro, this.state.currentDate);
        }

        // 9. Check for yearly boundary
        const dayOfYear = this.getDayOfYear(this.state.currentDate);
        if (dayOfYear === 1) {
            this.processYearlyUpdates();
        }

        // 10. Advance date
        this.state.currentDate = new Date(this.state.currentDate);
        this.state.currentDate.setDate(this.state.currentDate.getDate() + 1);
        this.state.tickCount++;
    }

    /**
     * Check if we should broadcast state update
     */
    shouldBroadcast(): boolean {
        const now = Date.now();
        if (now - this.lastBroadcastTime >= this.BROADCAST_INTERVAL_MS) {
            this.lastBroadcastTime = now;
            return true;
        }
        return false;
    }

    /**
     * Process yearly updates
     */
    private processYearlyUpdates(): void {
        // Update macro years elapsed
        this.state.macro.yearsElapsed++;
        decayStructuralRegimeShifts(this.state.macro);
        prunePolicyDecisions(this.state.macro);

        // Store each company's valuation at the start of the year
        for (const company of this.state.companies.values()) {
            if (company.status === 'active') {
                company.valuationAtStartOfYear = company.valuation;
            }
        }

        // Generate annual employee_change events
        this.generateAnnualEmployeeChangeEvents();

        // Check for game end conditions
        if (this.state.macro.singularityReached) {
            // Game end logic would go here
        }
    }

    private generateAnnualEmployeeChangeEvents(): void {
        if (!this.state.workforceSnapshots) {
            this.state.workforceSnapshots = {};
        }

        for (const company of this.state.companies.values()) {
            if (company.status !== 'active') continue;

            const currentHuman = company.humanEmployees;
            const currentAI =
                company.aiEmployees.assistants +
                company.aiEmployees.workers +
                company.aiEmployees.managers +
                company.aiEmployees.executives;

            const prev = this.state.workforceSnapshots[company.id];
            if (!prev) {
                this.state.workforceSnapshots[company.id] = { human: currentHuman, ai: currentAI };
                continue;
            }

            const humanJoined = Math.max(0, currentHuman - prev.human);
            const humanLeft = Math.max(0, prev.human - currentHuman);
            const aiJoined = Math.max(0, currentAI - prev.ai);
            const aiLeft = Math.max(0, prev.ai - currentAI);

            if (humanJoined === 0 && humanLeft === 0 && aiJoined === 0 && aiLeft === 0) {
                this.state.workforceSnapshots[company.id] = { human: currentHuman, ai: currentAI };
                continue;
            }

            const parts: string[] = [];
            if (humanJoined > 0 || humanLeft > 0) {
                const humanParts: string[] = [];
                if (humanJoined > 0)
                    humanParts.push(
                        `${formatEmployeeCount(humanJoined)} human employee${humanJoined === 1 ? '' : 's'} joined`
                    );
                if (humanLeft > 0) humanParts.push(`${formatEmployeeCount(humanLeft)} left`);
                parts.push(humanParts.join(', '));
            }
            if (aiJoined > 0 || aiLeft > 0) {
                const aiParts: string[] = [];
                if (aiJoined > 0)
                    aiParts.push(`${formatEmployeeCount(aiJoined)} AI employee${aiJoined === 1 ? '' : 's'} joined`);
                if (aiLeft > 0) aiParts.push(`${formatEmployeeCount(aiLeft)} left`);
                parts.push(aiParts.join(', '));
            }

            appendEvent(this.state, {
                id: uuidv4(),
                type: 'employee_change',
                timestamp: new Date(this.state.currentDate),
                title: `${company.name}: Workforce Changes`,
                description: parts.join('. '),
                companyId: company.id,
                companyName: company.name,
                data: { humanJoined, humanLeft, aiJoined, aiLeft }
            });

            this.state.workforceSnapshots[company.id] = { human: currentHuman, ai: currentAI };
        }
    }

    /**
     * Get day of year (1-365/366)
     */
    private getDayOfYear(date: Date): number {
        const start = new Date(date.getFullYear(), 0, 0);
        const diff = date.getTime() - start.getTime();
        return Math.floor(diff / (1000 * 60 * 60 * 24));
    }

    /**
     * Ensure policy state structures exist (backward compatibility)
     */
    private ensurePolicyState(): void {
        if (!this.state.macro.policyDecisions) {
            this.state.macro.policyDecisions = new Map();
        }
        if (!this.state.macro.pendingPolicyQuestions) {
            this.state.macro.pendingPolicyQuestions = [];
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
