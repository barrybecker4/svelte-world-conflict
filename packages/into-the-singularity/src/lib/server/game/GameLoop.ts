/**
 * Server-side game loop for Into the Singularity
 * Processes simulation ticks and updates game state
 */

import type { GameState, Company, GameEvent } from '$lib/game/types';
import { calculateDailyRevenue, calculateDailyCosts, calculateValuation } from '$lib/game/formulas';
import { updateMarketPrices } from '$lib/game/MarketUpdater';
import { updateMacroEconomy, updateGlobalAIPopulation } from '$lib/game/macro/macroEconomy';
import { advanceGlobalTech, applyRDInvestment } from '$lib/game/techTree/techTree';
import { processInvestmentOrders, calculatePortfolioValue } from '$lib/game/investments';
import { CorporateCalculator } from '$lib/game/CorporateCalculator';
import { updateCreditLine } from '$lib/game/loans';
import { processBlackSwanEvents } from '$lib/game/events/EventProcessor';
import { generateAIBudget, decideRDFocus } from '$lib/game/ai/AIDecisionEngine';
import { LOCATIONS } from '$lib/game/constants';
import { logger } from 'multiplayer-framework/shared';
import { v4 as uuidv4 } from 'uuid';

export class GameLoop {
    private state: GameState;
    private lastBroadcastTime: number = 0;
    private readonly BROADCAST_INTERVAL_MS = 2000; // Broadcast every 2 seconds
    private companyMetrics: Map<string, { productQuality: number; brandStrength: number }> = new Map();

    constructor(state: GameState) {
        this.state = state;
        this.lastBroadcastTime = Date.now();
        // Initialize company metrics tracking
        for (const company of state.companies.values()) {
            this.companyMetrics.set(company.id, {
                productQuality: company.productQuality,
                brandStrength: company.brandStrength
            });
        }
    }

    /**
     * Process a single game day tick
     */
    processDayTick(): void {
        // 1. Process black swan events
        const newBlackSwanEvents = processBlackSwanEvents(this.state);
        if (newBlackSwanEvents.length > 0) {
            logger.info(`[GameLoop] ${newBlackSwanEvents.length} new black swan events triggered`);
            // Log black swan events
            for (const event of newBlackSwanEvents) {
                this.logEvent({
                    id: uuidv4(),
                    type: 'black_swan',
                    timestamp: new Date(this.state.currentDate),
                    title: event.name,
                    description: event.description,
                    severity: event.severity,
                    data: { eventId: event.id }
                });
            }
        }

        // 2. Update macro economy (may trigger events)
        const previousInterestRate = this.state.macro.interestRate;
        const previousUnemployment = this.state.macro.unemploymentRate;
        
        // Get current snapshot before update to compare
        const previousSnapshot = this.state.macroHistory.length > 0
            ? this.state.macroHistory[this.state.macroHistory.length - 1]
            : null;
        
        updateMacroEconomy(this.state.macro, this.state);

        // Check for interest rate change and log event
        if (Math.abs(this.state.macro.interestRate - previousInterestRate) > 0.001) {
            this.logEvent({
                id: uuidv4(),
                type: 'fed_rate_change',
                timestamp: new Date(this.state.currentDate),
                title: 'Federal Reserve Changes Interest Rate',
                description: `Interest rate changed from ${(previousInterestRate * 100).toFixed(2)}% to ${(this.state.macro.interestRate * 100).toFixed(2)}%`,
                data: { oldRate: previousInterestRate, newRate: this.state.macro.interestRate }
            });
        }

        // Record daily snapshot of macro indicators
        // Only record if values have changed (to avoid duplicate entries when time is paused)
        const currentSnapshot = {
            date: new Date(this.state.currentDate),
            indicators: {
                gdpGrowthRate: this.state.macro.gdpGrowthRate,
                inflationRate: this.state.macro.inflationRate,
                unemploymentRate: this.state.macro.unemploymentRate,
                interestRate: this.state.macro.interestRate,
                marketSentiment: this.state.macro.marketSentiment,
                bitcoinAdoption: this.state.macro.bitcoinAdoption,
                fiatConfidence: this.state.macro.fiatConfidence,
                btcDeflationRate: this.state.macro.btcDeflationRate,
                assetPrices: {
                    stockIndex: this.state.macro.assetPrices.stockIndex || 0,
                    bondIndex: this.state.macro.assetPrices.bondIndex || 0,
                    gold: this.state.macro.assetPrices.gold || 0,
                    bitcoin: this.state.macro.assetPrices.bitcoin || 0,
                    realEstate: this.state.macro.assetPrices.realEstate || 0,
                },
            }
        };

        // Check if it's a new day (for asset price tracking)
        const isNewDay = !previousSnapshot || 
            previousSnapshot.date.toDateString() !== currentSnapshot.date.toDateString();

        // Only add snapshot if values changed or if it's a new day (for asset price tracking)
        const valuesChanged = !previousSnapshot || 
            previousSnapshot.indicators.gdpGrowthRate !== currentSnapshot.indicators.gdpGrowthRate ||
            previousSnapshot.indicators.inflationRate !== currentSnapshot.indicators.inflationRate ||
            previousSnapshot.indicators.unemploymentRate !== currentSnapshot.indicators.unemploymentRate ||
            previousSnapshot.indicators.interestRate !== currentSnapshot.indicators.interestRate ||
            Math.abs(previousSnapshot.indicators.marketSentiment - currentSnapshot.indicators.marketSentiment) > 0.001 ||
            Math.abs(previousSnapshot.indicators.bitcoinAdoption - currentSnapshot.indicators.bitcoinAdoption) > 0.001 ||
            Math.abs(previousSnapshot.indicators.fiatConfidence - currentSnapshot.indicators.fiatConfidence) > 0.5;

        if (valuesChanged || isNewDay) {
            this.state.macroHistory.push(currentSnapshot);
        } else {
            // Update the last entry's date if values haven't changed (for same-day updates)
            if (this.state.macroHistory.length > 0) {
                this.state.macroHistory[this.state.macroHistory.length - 1].date = new Date(this.state.currentDate);
            }
        }

        // Limit history to last 5 years (approximately 1825 days)
        const maxHistoryDays = 1825;
        if (this.state.macroHistory.length > maxHistoryDays) {
            this.state.macroHistory = this.state.macroHistory.slice(-maxHistoryDays);
        }

        // 3. Update market prices
        updateMarketPrices(this.state.macro);

        // Always record asset prices after market update (prices change daily)
        // Update the last entry with current asset prices
        if (this.state.macroHistory.length > 0) {
            const lastEntry = this.state.macroHistory[this.state.macroHistory.length - 1];
            lastEntry.indicators.assetPrices = {
                stockIndex: this.state.macro.assetPrices.stockIndex || 0,
                bondIndex: this.state.macro.assetPrices.bondIndex || 0,
                gold: this.state.macro.assetPrices.gold || 0,
                bitcoin: this.state.macro.assetPrices.bitcoin || 0,
                realEstate: this.state.macro.assetPrices.realEstate || 0,
            };
        } else {
            // If no history exists, create an entry with current asset prices
            this.state.macroHistory.push({
                date: new Date(this.state.currentDate),
                indicators: {
                    gdpGrowthRate: this.state.macro.gdpGrowthRate,
                    inflationRate: this.state.macro.inflationRate,
                    unemploymentRate: this.state.macro.unemploymentRate,
                    interestRate: this.state.macro.interestRate,
                    marketSentiment: this.state.macro.marketSentiment,
                    bitcoinAdoption: this.state.macro.bitcoinAdoption,
                    fiatConfidence: this.state.macro.fiatConfidence,
                    btcDeflationRate: this.state.macro.btcDeflationRate,
                    assetPrices: {
                        stockIndex: this.state.macro.assetPrices.stockIndex || 0,
                        bondIndex: this.state.macro.assetPrices.bondIndex || 0,
                        gold: this.state.macro.assetPrices.gold || 0,
                        bitcoin: this.state.macro.assetPrices.bitcoin || 0,
                        realEstate: this.state.macro.assetPrices.realEstate || 0,
                    },
                }
            });
        }

        // 4. Advance global tech (may trigger tech unlock events)
        const previousMilestones = [...this.state.macro.achievedMilestones];
        advanceGlobalTech(this.state.macro, this.state.currentDate);
        const newMilestones = this.state.macro.achievedMilestones.filter(m => !previousMilestones.includes(m));
        for (const milestone of newMilestones) {
            this.logEvent({
                id: uuidv4(),
                type: 'tech_unlock',
                timestamp: new Date(this.state.currentDate),
                title: 'Technology Milestone Unlocked',
                description: `Global tech milestone "${milestone}" has been achieved`,
                data: { milestone }
            });
        }

        // 5. Update global AI population
        const gameYear = this.state.currentDate.getFullYear();
        updateGlobalAIPopulation(this.state.macro, gameYear);

        // 6. Update each company (may trigger company events)
        for (const company of this.state.companies.values()) {
            if (company.status === 'active') {
                this.updateCompany(company);
                this.processCompanyEvents(company);
            }
        }

        // 7. Generate periodic events (unemployment releases, world events)
        this.generatePeriodicEvents();

        // 8. Check for weekly boundary
        const dayOfWeek = this.state.currentDate.getDay();
        if (dayOfWeek === 0) { // Sunday = start of week
            this.processWeeklyUpdates();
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

        // Consume 1/7th of weekly budget allocations each day
        const dayOfWeek = this.state.currentDate.getDay();
        if (dayOfWeek === 0) {
            // Sunday: Reset weekly budget remaining
            const discretionary = CorporateCalculator.calculateDiscretionaryBudget(company);
            company.weeklyBudgetRemaining = discretionary;
        } else {
            // Consume daily portion of budget
            const dailyBudgetConsumption = this.calculateDailyBudgetConsumption(company);
            if (company.weeklyBudgetRemaining !== undefined) {
                company.weeklyBudgetRemaining = Math.max(0, company.weeklyBudgetRemaining - dailyBudgetConsumption);
            }
        }

        // Update valuation
        company.valuation = calculateValuation(company, this.state.macro);
        company.sharePrice = company.valuation / 1_000_000; // 1M shares outstanding

        // Update net worth
        const portfolioValue = calculatePortfolioValue(company.portfolio, this.state.macro, this.state.companies);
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

            // 5. Apply engineering spending
            const weeklyEngineering = this.calculateWeeklySpending(company, 'engineering');
            if (weeklyEngineering > 0) {
                this.applyEngineeringEffects(company, weeklyEngineering);
            }

            // 6. Apply manufacturing spending
            const weeklyManufacturing = this.calculateWeeklySpending(company, 'manufacturing');
            if (weeklyManufacturing > 0) {
                this.applyManufacturingEffects(company, weeklyManufacturing);
            }

            // 7. Process investment orders
            if (company.weeklyBudget.investmentOrders.length > 0) {
                processInvestmentOrders(company, company.weeklyBudget.investmentOrders, this.state.macro);
                company.weeklyBudget.investmentOrders = []; // Clear processed orders
            }

            // 8. Process loans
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

            // 9. Update credit line
            updateCreditLine(company, this.state.macro);

            // 10. Reset weekly revenue counter
            company.weeklyRevenue = 0;
        }
    }

    /**
     * Process yearly updates
     */
    private processYearlyUpdates(): void {
        // Update macro years elapsed
        this.state.macro.yearsElapsed++;

        // Store each company's valuation at the start of the year
        for (const company of this.state.companies.values()) {
            if (company.status === 'active') {
                company.valuationAtStartOfYear = company.valuation;
            }
        }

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
    private calculateWeeklySpending(company: Company, category: 'rd' | 'marketing' | 'lobbying' | 'engineering' | 'manufacturing'): number {
        const discretionary = company.weeklyBudgetRemaining !== undefined 
            ? company.weeklyBudgetRemaining 
            : CorporateCalculator.calculateDiscretionaryBudget(company);
        const percent = category === 'rd' ? company.weeklyBudget.rdPercent :
                       category === 'marketing' ? company.weeklyBudget.marketingPercent :
                       category === 'lobbying' ? company.weeklyBudget.lobbyingPercent :
                       category === 'engineering' ? company.weeklyBudget.engineeringPercent :
                       company.weeklyBudget.manufacturingPercent;
        return discretionary * (percent / 100);
    }

    /**
     * Calculate daily budget consumption (1/7th of weekly allocations)
     */
    private calculateDailyBudgetConsumption(company: Company): number {
        const discretionary = company.weeklyBudgetRemaining !== undefined 
            ? company.weeklyBudgetRemaining 
            : CorporateCalculator.calculateDiscretionaryBudget(company);
        const totalPercent = company.weeklyBudget.rdPercent + 
                            company.weeklyBudget.marketingPercent + 
                            company.weeklyBudget.lobbyingPercent + 
                            company.weeklyBudget.maWarChestPercent +
                            company.weeklyBudget.engineeringPercent +
                            company.weeklyBudget.manufacturingPercent +
                            company.weeklyBudget.reservePercent;
        const weeklyAllocated = discretionary * (totalPercent / 100);
        return weeklyAllocated / 7; // 1/7th per day
    }

    /**
     * Apply engineering spending effects
     */
    private applyEngineeringEffects(company: Company, engineeringSpend: number): void {
        // Engineering improves product quality (similar to R&D but more focused)
        // $1M = 0.8 points (slightly less efficient than R&D)
        const qualityIncrease = (engineeringSpend / 1_000_000) * 0.8;
        company.productQuality = Math.min(100, company.productQuality + qualityIncrease);
    }

    /**
     * Apply manufacturing spending effects
     */
    private applyManufacturingEffects(company: Company, manufacturingSpend: number): void {
        // Manufacturing improves production efficiency and can reduce costs
        // Also contributes to product quality through better production processes
        const qualityIncrease = (manufacturingSpend / 1_000_000) * 0.5;
        company.productQuality = Math.min(100, company.productQuality + qualityIncrease);
        
        // Manufacturing can also improve brand strength through quality reputation
        const brandIncrease = (manufacturingSpend / 1_000_000) * 0.3;
        company.brandStrength = Math.min(100, company.brandStrength + brandIncrease);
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
     * Process company-specific events
     */
    private processCompanyEvents(company: Company): void {
        // Employee leave/join based on morale and budget
        if (Math.random() < 0.01) { // 1% chance per day
            const morale = company.humanWorkforce.morale;
            if (morale < 50 && company.humanEmployees > 0) {
                const leaving = Math.floor(Math.random() * 3) + 1;
                company.humanEmployees = Math.max(0, company.humanEmployees - leaving);
                company.humanWorkforce.count = company.humanEmployees;
                this.logEvent({
                    id: uuidv4(),
                    type: 'employee_leave',
                    timestamp: new Date(this.state.currentDate),
                    title: `${company.name}: Employees Leaving`,
                    description: `${leaving} employee(s) left due to low morale (${morale.toFixed(0)}/100)`,
                    companyId: company.id,
                    companyName: company.name,
                    data: { count: leaving, morale }
                });
            }
        }

        // Employee join if budget allows
        if (Math.random() < 0.005 && company.weeklyBudgetRemaining && company.weeklyBudgetRemaining > 10000) {
            const joining = Math.floor(Math.random() * 2) + 1;
            company.humanEmployees += joining;
            company.humanWorkforce.count = company.humanEmployees;
            this.logEvent({
                id: uuidv4(),
                type: 'employee_join',
                timestamp: new Date(this.state.currentDate),
                title: `${company.name}: New Hires`,
                description: `${joining} new employee(s) joined the company`,
                companyId: company.id,
                companyName: company.name,
                data: { count: joining }
            });
        }

        // Track significant company metric changes
        const prevMetrics = this.companyMetrics.get(company.id) || { productQuality: company.productQuality, brandStrength: company.brandStrength };
        const prevQuality = prevMetrics.productQuality;
        const prevBrand = prevMetrics.brandStrength;
        
        // Check for significant changes (5+ points)
        if (Math.abs(company.productQuality - prevQuality) > 5) {
            this.logEvent({
                id: uuidv4(),
                type: 'company_metric_change',
                timestamp: new Date(this.state.currentDate),
                title: `${company.name}: Product Quality Change`,
                description: `Product quality changed from ${prevQuality.toFixed(1)} to ${company.productQuality.toFixed(1)}`,
                companyId: company.id,
                companyName: company.name,
                data: { metric: 'productQuality', oldValue: prevQuality, newValue: company.productQuality }
            });
        }
        if (Math.abs(company.brandStrength - prevBrand) > 5) {
            this.logEvent({
                id: uuidv4(),
                type: 'company_metric_change',
                timestamp: new Date(this.state.currentDate),
                title: `${company.name}: Brand Strength Change`,
                description: `Brand strength changed from ${prevBrand.toFixed(1)} to ${company.brandStrength.toFixed(1)}`,
                companyId: company.id,
                companyName: company.name,
                data: { metric: 'brandStrength', oldValue: prevBrand, newValue: company.brandStrength }
            });
        }
        
        // Update tracked metrics
        this.companyMetrics.set(company.id, {
            productQuality: company.productQuality,
            brandStrength: company.brandStrength
        });
    }

    /**
     * Generate periodic events (unemployment releases, world events)
     */
    private generatePeriodicEvents(): void {
        const dayOfWeek = this.state.currentDate.getDay();
        const dayOfMonth = this.state.currentDate.getDate();

        // Unemployment releases on first Friday of month
        if (dayOfWeek === 5 && dayOfMonth <= 7) {
            this.logEvent({
                id: uuidv4(),
                type: 'unemployment_release',
                timestamp: new Date(this.state.currentDate),
                title: 'Unemployment Report Released',
                description: `Unemployment rate: ${(this.state.macro.unemploymentRate * 100).toFixed(2)}%`,
                data: { unemploymentRate: this.state.macro.unemploymentRate }
            });
        }

        // World events (political, strikes, etc.) - rare
        if (Math.random() < 0.001) { // 0.1% chance per day
            const events = [
                { title: 'Political Leadership Change', desc: 'New political leadership announced in major economy' },
                { title: 'Major Strike', desc: 'Workers strike across multiple industries' },
                { title: 'Civil Unrest', desc: 'Riots reported in major cities' },
                { title: 'Terrorist Attack', desc: 'Security incident reported' },
                { title: 'Economic Summit', desc: 'World leaders meet to discuss economic policy' }
            ];
            const event = events[Math.floor(Math.random() * events.length)];
            this.logEvent({
                id: uuidv4(),
                type: 'world_event',
                timestamp: new Date(this.state.currentDate),
                title: event.title,
                description: event.desc,
                severity: Math.random() < 0.3 ? 3 : 2
            });
        }

        // Macro econometric changes
        if (Math.random() < 0.002) { // 0.2% chance per day
            const changes = [
                { metric: 'GDP Growth', value: this.state.macro.gdpGrowthRate, format: (v: number) => `${(v * 100).toFixed(2)}%` },
                { metric: 'Inflation Rate', value: this.state.macro.inflationRate, format: (v: number) => `${(v * 100).toFixed(2)}%` },
                { metric: 'Political Stability', value: this.state.macro.politicalStability, format: (v: number) => `${v.toFixed(1)}/100` }
            ];
            const change = changes[Math.floor(Math.random() * changes.length)];
            this.logEvent({
                id: uuidv4(),
                type: 'macro_change',
                timestamp: new Date(this.state.currentDate),
                title: `${change.metric} Update`,
                description: `Current ${change.metric}: ${change.format(change.value)}`,
                data: { metric: change.metric, value: change.value }
            });
        }
    }

    /**
     * Log an event to the event log
     */
    private logEvent(event: GameEvent): void {
        this.state.eventLog.push(event);
        // Keep only last 1000 events
        if (this.state.eventLog.length > 1000) {
            this.state.eventLog = this.state.eventLog.slice(-1000);
        }
    }

    /**
     * Get current game state
     */
    getState(): GameState {
        return this.state;
    }
}
