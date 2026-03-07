// Company-related type definitions

import type { Industry, Location } from './core';
import type { TradableAsset } from './events';

export interface HumanWorkforce {
    count: number;
    averageSalary: number;
}

export interface AIEmployeeCounts {
    assistants: number;
    workers: number;
    managers: number;
    executives: number;
}

export interface InvestmentOrder {
    asset: TradableAsset | { type: 'player_company'; playerId: string };
    type: 'market' | 'limit';
    side: 'buy' | 'sell';
    amount: number;
    limitPrice?: number;
    strategyTag?: 'ai_bitcoin_standard_conversion';
}

export interface Portfolio {
    stock_index: number;
    bond_index: number;
    gold: number;
    /** Bitcoin holdings in BTC (not satoshis). Used with asset price for portfolio value. */
    bitcoin: number;
    real_estate: number;
    player_companies: Map<string, number>;
}

export interface WeeklyBudget {
    // Discretionary spending (percentages). Reserve is derived as leftover.
    rdPercent: number; // 0-100
    marketingPercent: number;
    engineeringPercent: number;
    manufacturingPercent: number;

    // AI to Human workforce allocation (0-100%, separate from discretionary spending)
    // 0% = all human employees, 100% = all AI employees
    aiPayrollPercent: number; // 0-100

    hiringPlan: HiringPlan;

    // Investment orders
    investmentOrders: InvestmentOrder[];

    // Financing
    loanRequest: number;
    loanRepayment: number;

    /** AI-only: amount of cash to spend on stock buyback this week (0 = none). */
    stockBuybackAmount?: number;
}

/** Reserve percent = 100 minus sum of four discretionary categories. */
export function getReservePercent(wb: {
    rdPercent: number;
    marketingPercent: number;
    engineeringPercent: number;
    manufacturingPercent: number;
}): number {
    const sum =
        wb.rdPercent +
        wb.marketingPercent +
        wb.engineeringPercent +
        wb.manufacturingPercent;
    return Math.max(0, 100 - sum);
}

export interface HiringPlan {
    humans: number;
    aiAssistants: number;
    aiWorkers: number;
    aiManagers: number;
    aiExecutives: number;
}

export function createEmptyHiringPlan(): HiringPlan {
    return {
        humans: 0,
        aiAssistants: 0,
        aiWorkers: 0,
        aiManagers: 0,
        aiExecutives: 0
    };
}

export interface DailyCosts {
    payroll: number;
    aiServices: number;
    infrastructure: number;
    debtService: number;
    rdSpend: number;
    marketingSpend: number;
    total: number;
}

export interface CompanyTechState {
    cumulativeRDSpend: number;
    rdEfficiency: number; // 0.5 - 2.0
    milestoneProgress: Map<string, number>; // Per-milestone progress
    unlockedMilestones: string[];
    firstMoverBonuses: Map<string, number>;
    rdFocus: string | null; // Current R&D target
    /** Licensor company id -> milestone/patent ids this company can use under license */
    licensedMilestones?: Map<string, string[]>;
    /** Industry patents unlocked via R&D (in sequence) */
    unlockedPatents: string[];
    /** Patent id -> 0-100 progress toward next patent */
    patentProgress: Map<string, number>;
}

export interface HumanityMetrics {
    // Positive
    techAcceleration: number;
    jobsCreatedNet: number;
    ubiContributions: number;
    openResearch: number;
    crisisMitigation: number;
    survivalBonus: number;

    // Negative
    massLayoffs: number;
    workerExploitation: number;
    crisisProfiteering: number;
}

export interface BankruptcyCause {
    type: 'player_action' | 'other_player_action' | 'macro_event' | 'market_forces';
    description: string;
    details?: {
        actionType?: string;
        playerName?: string;
        eventName?: string;
        eventType?: string;
    };
}

export interface Company {
    id: string;
    name: string;
    founderId: string;
    industry: Industry;
    /** True when company is controlled by AI; set at creation */
    isAI?: boolean;
    /** AI difficulty for budget decisions; set at creation for AI companies */
    aiDifficulty?: 'easy' | 'medium' | 'hard';
    aiState?: {
        bitcoinStandardConversionCompleted?: boolean;
    };
    location: Location;
    status: 'active' | 'bankrupt' | 'acquired';
    bankruptcyCause?: BankruptcyCause; // Set when company goes bankrupt
    /** Set when status is 'acquired'; id of the company that acquired this one */
    acquiredByCompanyId?: string;

    // Financials
    cash: number;
    creditLine: number;
    creditUsed: number;
    totalDebt: number;
    dailyRevenue: number;
    dailyCosts: DailyCosts;
    weeklyRevenue: number;
    trailingAnnualRevenue: number;
    revenueGrowthRate: number;
    valuation: number;
    valuationAtStartOfYear: number; // Valuation at the start of the most recent year
    /** Share price in BTC at the moment of Bitcoin standard transition; used as warning baseline for the rest of that year. */
    sharePriceAtBtcTransition?: number;
    sharesOutstanding: number;
    sharePrice: number;
    profitMargin: number;
    netWorth: number;

    // Market position
    marketShare: number;
    productQuality: number;
    brandStrength: number;

    // Workforce
    humanEmployees: number;
    aiEmployees: AIEmployeeCounts;
    humanWorkforce: HumanWorkforce;

    // Budget & Investments
    weeklyBudget: WeeklyBudget;
    weeklyBudgetRemaining: number; // Tracks remaining budget for current week
    portfolio: Portfolio;

    // Tech & Metrics
    techState: CompanyTechState;
    humanityMetrics: HumanityMetrics;

    // Time control
    timeVote: number;
}

export interface PublicCompanyInfo {
    id: string;
    name: string;
    industry: Industry;
    location: Location;
    status: 'active' | 'bankrupt' | 'acquired';
    valuation: number;
    sharePrice: number;
    trailingAnnualRevenue: number;
    humanEmployees: number;
    totalEmployees: number; // human + AI
    // Tech milestones (major unlocks only)
    majorMilestones: string[];
}
