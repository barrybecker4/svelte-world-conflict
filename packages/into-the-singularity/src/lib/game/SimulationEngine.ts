// Main simulation engine - runs the game loop

import type { GameState, Company, MacroState } from './types';
import { TimeControlImpl } from './TimeControl';
import { calculateDailyRevenue, calculateDailyCosts, calculateValuation } from './formulas';
import { updateMarketPrices } from './MarketUpdater';
import { updateMacroEconomy, updateGlobalAIPopulation } from './macroEconomy';
import { advanceGlobalTech, applyRDInvestment } from './techTree';
import { processInvestmentOrders, calculatePortfolioValue } from './investments';
import { CorporateCalculator } from './CorporateCalculator';
import { updateCreditLine } from './loans';
import { LOCATIONS } from './constants';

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
        // 1. Update macro economy
        updateMacroEconomy(this.state.macro, this.state);
        
        // 2. Update market prices
        updateMarketPrices(this.state.macro);
        
        // 3. Advance global tech
        advanceGlobalTech(this.state.macro, this.state.currentDate);
        
        // 4. Update global AI population
        const gameYear = this.state.currentDate.getFullYear();
        updateGlobalAIPopulation(this.state.macro, gameYear);
        
        // 5. Update each company
        for (const company of this.state.companies.values()) {
            if (company.status === 'active') {
                this.updateCompany(company);
            }
        }

        // 6. Check for weekly boundary
        const dayOfWeek = this.state.currentDate.getDay();
        if (dayOfWeek === 0) { // Sunday = start of week
            this.processWeeklyUpdates();
        }

        // 7. Check for yearly boundary
        const dayOfYear = this.getDayOfYear(this.state.currentDate);
        if (dayOfYear === 1) {
            this.processYearlyUpdates();
        }

        // 8. Advance date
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

        // Update net worth (cash + valuation + portfolio - debt)
        const portfolioValue = calculatePortfolioValue(company.portfolio, this.state.macro, this.state.companies);
        company.netWorth = company.cash + company.valuation + portfolioValue - company.totalDebt;
        
        // Update revenue growth rate
        company.revenueGrowthRate = CorporateCalculator.calculateRevenueGrowthRate(company);
    }

    /**
     * Process weekly updates (budget allocations take effect)
     */
    private processWeeklyUpdates(): void {
        for (const company of this.state.companies.values()) {
            if (company.status !== 'active') continue;
            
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
            
            // 4. Apply lobbying spending (simplified for Phase 2)
            // Will have more effects in Phase 5
            
            // 5. Process investment orders
            processInvestmentOrders(company, this.state.macro, this.state.companies);
            
            // 6. Update credit line (may change with valuation/monetary standard)
            updateCreditLine(company, this.state.macro);
            
            // 7. Process loan requests/repayments (simplified for Phase 2)
            if (company.weeklyBudget.loanRequest > 0) {
                this.processLoanRequest(company);
            }
            if (company.weeklyBudget.loanRepayment > 0) {
                this.processLoanRepayment(company);
            }
            
            // 7. Decay quality and brand (slowly if no spending)
            this.decayQualityAndBrand(company);
            
            // 9. Reset weekly revenue tracking
            company.weeklyRevenue = 0;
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
        // AI costs are handled in daily cost calculation
        company.aiEmployees.assistants = Math.max(0, company.aiEmployees.assistants + plan.aiAssistants);
        company.aiEmployees.workers = Math.max(0, company.aiEmployees.workers + plan.aiWorkers);
        company.aiEmployees.managers = Math.max(0, company.aiEmployees.managers + plan.aiManagers);
        company.aiEmployees.executives = Math.max(0, company.aiEmployees.executives + plan.aiExecutives);
    }
    
    /**
     * Calculate weekly spending for a category
     */
    private calculateWeeklySpending(company: Company, category: 'rd' | 'marketing' | 'lobbying'): number {
        const weeklyDiscretionary = this.calculateWeeklyDiscretionary(company);
        switch (category) {
            case 'rd':
                return weeklyDiscretionary * (company.weeklyBudget.rdPercent / 100);
            case 'marketing':
                return weeklyDiscretionary * (company.weeklyBudget.marketingPercent / 100);
            case 'lobbying':
                return weeklyDiscretionary * (company.weeklyBudget.lobbyingPercent / 100);
        }
    }
    
    /**
     * Calculate weekly discretionary budget
     */
    private calculateWeeklyDiscretionary(company: Company): number {
        // Use CorporateCalculator
        return CorporateCalculator.calculateDiscretionaryBudget(company);
    }
    
    /**
     * Process loan request
     */
    private processLoanRequest(company: Company): void {
        const maxLoan = company.creditLine - company.totalDebt;
        const loanAmount = Math.min(company.weeklyBudget.loanRequest, maxLoan);
        if (loanAmount > 0) {
            company.totalDebt += loanAmount;
            company.cash += loanAmount;
            company.creditUsed += loanAmount;
        }
        company.weeklyBudget.loanRequest = 0;
    }
    
    /**
     * Process loan repayment
     */
    private processLoanRepayment(company: Company): void {
        const repayment = Math.min(company.weeklyBudget.loanRepayment, company.totalDebt, company.cash);
        if (repayment > 0) {
            company.totalDebt -= repayment;
            company.cash -= repayment;
            company.creditUsed = Math.max(0, company.creditUsed - repayment);
        }
        company.weeklyBudget.loanRepayment = 0;
    }
    
    /**
     * Decay quality and brand if no spending
     */
    private decayQualityAndBrand(company: Company): void {
        // Quality decays 1 point per month if no R&D
        if (company.weeklyBudget.rdPercent === 0) {
            company.productQuality = Math.max(0, company.productQuality - 1 / 4); // 1/4 point per week
        }
        
        // Brand decays 0.5 points per month if no marketing
        if (company.weeklyBudget.marketingPercent === 0) {
            company.brandStrength = Math.max(0, company.brandStrength - 0.5 / 4); // 0.5/4 point per week
        }
    }
    

    /**
     * Process yearly updates
     */
    private processYearlyUpdates(): void {
        // Years elapsed is already incremented in macro economy updates
        // Additional yearly processing can go here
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

