/**
 * Server-side game loop for Into the Singularity
 * Processes simulation ticks and updates game state
 */

import type { GameState, Company } from '$lib/game/types';
import { calculateDailyRevenue, calculateDailyCosts, calculateValuation } from '$lib/game/formulas';
import { updateMarketPrices } from '$lib/game/MarketUpdater';
import { updateMacroEconomy, updateGlobalAIPopulation } from '$lib/game/macroEconomy';
import { advanceGlobalTech, applyRDInvestment } from '$lib/game/techTree';
import { processInvestmentOrders, calculatePortfolioValue } from '$lib/game/investments';
import { CorporateCalculator } from '$lib/game/CorporateCalculator';
import { updateCreditLine } from '$lib/game/loans';
import { processBlackSwanEvents } from '$lib/game/EventProcessor';
import { generateAIBudget, decideRDFocus } from '$lib/game/AIDecisionEngine';
import { LOCATIONS } from '$lib/game/constants';
import { logger } from 'multiplayer-framework/shared';

export class GameLoop {
    private state: GameState;
    private lastBroadcastTime: number = 0;
    private readonly BROADCAST_INTERVAL_MS = 2000; // Broadcast every 2 seconds

    constructor(state: GameState) {
        this.state = state;
        this.lastBroadcastTime = Date.now();
    }

    /**
     * Process a single game day tick
     */
    processDayTick(): void {
        // 1. Process black swan events
        const newEvents = processBlackSwanEvents(this.state);
        if (newEvents.length > 0) {
            logger.info(`[GameLoop] ${newEvents.length} new events triggered`);
        }
        
        // 2. Update macro economy
        updateMacroEconomy(this.state.macro, this.state);
        
        // 3. Update market prices
        updateMarketPrices(this.state.macro);
        
        // 4. Advance global tech
        advanceGlobalTech(this.state.macro, this.state.currentDate);
        
        // 5. Update global AI population
        const gameYear = this.state.currentDate.getFullYear();
        updateGlobalAIPopulation(this.state.macro, gameYear);
        
        // 6. Update each company
        for (const company of this.state.companies.values()) {
            if (company.status === 'active') {
                this.updateCompany(company);
            }
        }

        // 7. Check for weekly boundary
        const dayOfWeek = this.state.currentDate.getDay();
        if (dayOfWeek === 0) { // Sunday = start of week
            this.processWeeklyUpdates();
        }

        // 8. Check for yearly boundary
        const dayOfYear = this.getDayOfYear(this.state.currentDate);
        if (dayOfYear === 1) {
            this.processYearlyUpdates();
        }

        // 9. Advance date
        this.state.currentDate = new Date(this.state.currentDate);
        this.state.currentDate.setDate(this.state.currentDate.getDate() + 1);
        this.state.tickCount++;
    }

    /**
     * Process time progression based on actual rate
     * Returns true if state changed and should broadcast
     */
    processTime(elapsedSeconds: number): boolean {
        const daysToProcess = this.state.timeControl.getDaysToProcess(elapsedSeconds);
        
        if (daysToProcess < 1) {
            return false; // Not enough time elapsed for a full day
        }

        // Process each day
        const daysProcessed = Math.floor(daysToProcess);
        for (let i = 0; i < daysProcessed; i++) {
            this.processDayTick();
        }

        return daysProcessed > 0;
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

        // Update net worth
        const portfolioValue = calculatePortfolioValue(company.portfolio, this.state.macro.assetPrices);
        company.netWorth = company.cash + company.valuation + portfolioValue - company.totalDebt;

        // Update profit margin
        company.profitMargin = dailyRevenue > 0 
            ? (dailyRevenue - dailyCosts.total) / dailyRevenue 
            : 0;

        // Update revenue growth rate
        company.revenueGrowthRate = CorporateCalculator.calculateRevenueGrowthRate(company);
    }

    /**
     * Process weekly updates (budget allocations take effect)
     */
    private processWeeklyUpdates(): void {
        for (const company of this.state.companies.values()) {
            if (company.status !== 'active') continue;
            
            // Check if this is an AI player and generate budget if needed
            // Note: AI player detection would need player records, simplified for now
            // if (isAI && this.needsAIBudgetUpdate(company)) {
            //     const aiBudget = generateAIBudget(company, this.state, this.state.config.aiDifficulty);
            //     company.weeklyBudget = aiBudget;
            //     
            //     if (!company.techState.rdFocus) {
            //         company.techState.rdFocus = decideRDFocus(company, this.state.macro);
            //     }
            // }
            
            // 1. Process hiring/firing
            this.processWorkforceChanges(company);
            
            // 2. Apply R&D spending
            const weeklyRD = this.calculateWeeklySpending(company, 'rd');
            if (weeklyRD > 0) {
                CorporateCalculator.updateProductQuality(company, weeklyRD);
                // Apply R&D to tech tree if target is set
                if (company.techState.rdFocus) {
                    applyRDInvestment(company, weeklyRD, company.techState.rdFocus, this.state.macro);
                }
            }
            
            // 3. Apply marketing spending
            const weeklyMarketing = this.calculateWeeklySpending(company, 'marketing');
            if (weeklyMarketing > 0) {
                CorporateCalculator.updateBrandStrength(company, weeklyMarketing);
            }
            
            // 4. Apply lobbying spending
            const weeklyLobbying = this.calculateWeeklySpending(company, 'lobbying');
            if (weeklyLobbying > 0) {
                this.applyLobbyingEffects(company, weeklyLobbying);
            }
            
            // 5. Process investment orders
            if (company.weeklyBudget.investmentOrders.length > 0) {
                processInvestmentOrders(company, company.weeklyBudget.investmentOrders, this.state.macro);
                company.weeklyBudget.investmentOrders = []; // Clear processed orders
            }
            
            // 6. Process loans
            if (company.weeklyBudget.loanRequest > 0) {
                const availableCredit = company.creditLine - company.creditUsed;
                const loanAmount = Math.min(company.weeklyBudget.loanRequest, availableCredit);
                if (loanAmount > 0) {
                    company.cash += loanAmount;
                    company.creditUsed += loanAmount;
                    company.totalDebt += loanAmount;
                }
                company.weeklyBudget.loanRequest = 0;
            }
            
            if (company.weeklyBudget.loanRepayment > 0) {
                const repayment = Math.min(company.weeklyBudget.loanRepayment, company.totalDebt, company.cash);
                company.cash -= repayment;
                company.totalDebt -= repayment;
                company.creditUsed = Math.max(0, company.creditUsed - repayment);
                company.weeklyBudget.loanRepayment = 0;
            }
            
            // 7. Update credit line
            updateCreditLine(company, this.state.macro);
            
            // 8. Reset weekly revenue counter
            company.weeklyRevenue = 0;
        }
    }

    /**
     * Process yearly updates
     */
    private processYearlyUpdates(): void {
        // Update macro years elapsed
        this.state.macro.yearsElapsed++;
        
        // Check for game end conditions
        if (this.state.macro.singularityReached) {
            // Game end logic would go here
        }
    }

    /**
     * Apply lobbying effects
     */
    private applyLobbyingEffects(company: Company, lobbyingSpend: number): void {
        // Diminishing returns
        const effectiveness = Math.log10(lobbyingSpend + 1) / 10;
        
        // Influence regulatory environment
        const currentReg = this.state.macro.regulatoryEnvironment[company.industry];
        const improvement = effectiveness * 0.01;
        this.state.macro.regulatoryEnvironment[company.industry] = Math.min(1, currentReg + improvement);
        
        // Track for humanity score
        if (lobbyingSpend > company.weeklyRevenue * 0.1) {
            company.humanityMetrics.excessiveLobbying += effectiveness * 10;
        }
    }
    
    /**
     * Process workforce changes (hiring/firing)
     */
    private processWorkforceChanges(company: Company): void {
        const plan = company.weeklyBudget.hiringPlan;
        const location = LOCATIONS[company.location];
        const baseSalary = 100_000 * location.costMultiplier;
        
        // Hire/fire humans
        if (plan.humans !== 0) {
            const cost = Math.abs(plan.humans) * baseSalary / 52; // Weekly cost
            if (plan.humans > 0 && company.cash >= cost) {
                company.humanEmployees += plan.humans;
                company.humanWorkforce.count = company.humanEmployees;
                company.cash -= cost;
                company.humanityMetrics.jobsCreatedNet += plan.humans;
            } else if (plan.humans < 0) {
                company.humanEmployees = Math.max(0, company.humanEmployees + plan.humans);
                company.humanWorkforce.count = company.humanEmployees;
                company.humanityMetrics.jobsCreatedNet += plan.humans; // Negative
                if (Math.abs(plan.humans) > 10) {
                    company.humanityMetrics.massLayoffs += Math.abs(plan.humans);
                }
            }
        }
        
        // Hire AI (simplified - just add to counts)
        company.aiEmployees.assistants = Math.max(0, company.aiEmployees.assistants + plan.aiAssistants);
        company.aiEmployees.workers = Math.max(0, company.aiEmployees.workers + plan.aiWorkers);
        company.aiEmployees.managers = Math.max(0, company.aiEmployees.managers + plan.aiManagers);
        company.aiEmployees.executives = Math.max(0, company.aiEmployees.executives + plan.aiExecutives);
    }
    
    /**
     * Calculate weekly spending for a category
     */
    private calculateWeeklySpending(company: Company, category: 'rd' | 'marketing' | 'lobbying'): number {
        const discretionary = CorporateCalculator.calculateDiscretionaryBudget(company);
        const percent = category === 'rd' ? company.weeklyBudget.rdPercent :
                       category === 'marketing' ? company.weeklyBudget.marketingPercent :
                       company.weeklyBudget.lobbyingPercent;
        return discretionary * (percent / 100);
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

