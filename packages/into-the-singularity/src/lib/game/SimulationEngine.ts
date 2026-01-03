// Main simulation engine - runs the game loop

import type { GameState, Company, MacroState } from './types';
import { TimeControlImpl } from './TimeControl';
import { calculateDailyRevenue, calculateDailyCosts, calculateValuation } from './formulas';

export class SimulationEngine {
    private state: GameState;
    private lastTickTime: number = 0;
    private isRunning: boolean = false;
    private tickInterval: number | null = null;
    private onStateUpdate?: (state: GameState) => void;

    constructor(state: GameState, onStateUpdate?: (state: GameState) => void) {
        this.state = state;
        this.lastTickTime = Date.now();
        this.onStateUpdate = onStateUpdate;
    }

    /**
     * Start the simulation loop
     */
    start(): void {
        if (this.isRunning) return;
        this.isRunning = true;
        this.lastTickTime = Date.now();
        this.tick();
    }

    /**
     * Stop the simulation loop
     */
    stop(): void {
        this.isRunning = false;
        if (this.tickInterval !== null) {
            clearInterval(this.tickInterval);
            this.tickInterval = null;
        }
    }

    /**
     * Main tick loop - called every frame
     */
    private tick(): void {
        if (!this.isRunning) return;

        const now = Date.now();
        const elapsedSeconds = (now - this.lastTickTime) / 1000;
        this.lastTickTime = now;

        // Calculate how many game days to process
        const daysToProcess = this.state.timeControl.getDaysToProcess(elapsedSeconds);

        // Process each day
        let daysProcessed = 0;
        for (let i = 0; i < Math.floor(daysToProcess); i++) {
            this.processDayTick();
            daysProcessed++;
        }

        // Notify state update if any days were processed
        if (daysProcessed > 0 && this.onStateUpdate) {
            this.onStateUpdate(this.state);
        }

        // Schedule next tick (aim for ~60fps)
        this.tickInterval = setTimeout(() => this.tick(), 16) as unknown as number;
    }

    /**
     * Process a single game day
     */
    private processDayTick(): void {
        // 1. Update each company
        for (const company of this.state.companies.values()) {
            if (company.status === 'active') {
                this.updateCompany(company);
            }
        }

        // 2. Check for weekly boundary
        const dayOfWeek = this.state.currentDate.getDay();
        if (dayOfWeek === 0) { // Sunday = start of week
            this.processWeeklyUpdates();
        }

        // 3. Check for yearly boundary
        const dayOfYear = this.getDayOfYear(this.state.currentDate);
        if (dayOfYear === 1) {
            this.processYearlyUpdates();
        }

        // 4. Advance date
        this.state.currentDate = new Date(this.state.currentDate);
        this.state.currentDate.setDate(this.state.currentDate.getDate() + 1);
        this.state.tickCount++;
    }

    /**
     * Update a single company for one day
     */
    private updateCompany(company: Company): void {
        // Calculate revenue and costs
        const dailyRevenue = calculateDailyRevenue(company, this.state.macro, this.state.currentDate);
        const dailyCosts = calculateDailyCosts(company, this.state.macro);

        // Update company financials
        company.dailyRevenue = dailyRevenue;
        company.dailyCosts = dailyCosts;
        company.cash += dailyRevenue - dailyCosts.total;

        // Update trailing annual revenue (simplified: just accumulate)
        company.weeklyRevenue += dailyRevenue;
        company.trailingAnnualRevenue = company.weeklyRevenue * 52; // Rough estimate

        // Update valuation
        company.valuation = calculateValuation(company, this.state.macro);
        company.sharePrice = company.valuation / 1_000_000; // 1M shares outstanding

        // Update profit margin
        company.profitMargin = company.dailyRevenue > 0
            ? (company.dailyRevenue - company.dailyCosts.total) / company.dailyRevenue
            : 0;

        // Update net worth (cash + valuation - debt)
        company.netWorth = company.cash + company.valuation - company.totalDebt;
    }

    /**
     * Process weekly updates (budget allocations take effect)
     */
    private processWeeklyUpdates(): void {
        // Phase 1: Budget allocations are set but not yet applied
        // Phase 2: Will apply hiring/firing, R&D, marketing, etc.
        
        // Reset weekly revenue tracking
        for (const company of this.state.companies.values()) {
            if (company.status === 'active') {
                company.weeklyRevenue = 0;
            }
        }
    }

    /**
     * Process yearly updates
     */
    private processYearlyUpdates(): void {
        this.state.macro.yearsElapsed++;
        
        // Update macro state (simplified for Phase 1)
        // Phase 2: Will implement full macro simulation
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
     * Get current game state
     */
    getState(): GameState {
        return this.state;
    }
}

