import type { AiStance, Industry, Location } from '../core';
import type { TradableAsset } from '../events';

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

export interface RecurringAssetBuyEntry {
    asset: TradableAsset;
    amount: number;
}

export interface RecurringBuyYearRollup {
    yearKey: string;
    totalSpent: number;
    spentByAsset: Partial<Record<TradableAsset, number>>;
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
    bitcoin: number;
    real_estate: number;
    player_companies: Map<string, number>;
}

export interface HiringPlan {
    humans: number;
    aiAssistants: number;
    aiWorkers: number;
    aiManagers: number;
    aiExecutives: number;
}

export interface WeeklyBudget {
    rdPercent: number;
    marketingPercent: number;
    engineeringPercent: number;
    manufacturingPercent: number;
    aiPayrollPercent: number;
    hiringPlan: HiringPlan;
    investmentOrders: InvestmentOrder[];
    loanRequest: number;
    loanRepayment: number;
    stockBuybackAmount?: number;
}

export function getReservePercent(wb: {
    rdPercent: number;
    marketingPercent: number;
    engineeringPercent: number;
    manufacturingPercent: number;
}): number {
    const sum = wb.rdPercent + wb.marketingPercent + wb.engineeringPercent + wb.manufacturingPercent;
    return Math.max(0, 100 - sum);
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
    taxes?: number;
    total: number;
}

export interface CompanyTechState {
    cumulativeRDSpend: number;
    rdEfficiency: number;
    milestoneProgress: Map<string, number>;
    unlockedMilestones: string[];
    firstMoverBonuses: Map<string, number>;
    rdFocus: string | null;
    licensedMilestones?: Map<string, string[]>;
    unlockedPatents: string[];
    patentProgress: Map<string, number>;
}

export interface HumanityMetrics {
    techAcceleration: number;
    jobsCreatedNet: number;
    ubiContributions: number;
    openResearch: number;
    crisisMitigation: number;
    survivalBonus: number;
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
    isAI?: boolean;
    aiDifficulty?: 'easy' | 'medium' | 'hard';
    aiStance?: AiStance;
    aiState?: {
        bitcoinStandardConversionCompleted?: boolean;
    };
    location: Location;
    status: 'active' | 'bankrupt' | 'acquired';
    bankruptcyCause?: BankruptcyCause;
    acquiredByCompanyId?: string;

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
    valuationAtStartOfYear: number;
    sharePriceAtBtcTransition?: number;
    sharesOutstanding: number;
    sharePrice: number;
    profitMargin: number;
    netWorth: number;

    taxesPaidDaily?: number;
    effectiveCorporateTaxRate?: number;
    /** When progressive: statutory bracket rate (0.1, 0.25, 0.4) for stable display. */
    statutoryCorporateTaxRate?: number;

    marketShare: number;
    productQuality: number;
    brandStrength: number;

    humanEmployees: number;
    aiEmployees: AIEmployeeCounts;
    humanWorkforce: HumanWorkforce;

    weeklyBudget: WeeklyBudget;
    weeklyBudgetRemaining: number;
    portfolio: Portfolio;

    /** Human weekly auto-buy on Markets; one entry per asset. */
    recurringAssetBuys?: RecurringAssetBuyEntry[];
    /** @deprecated Loaded from old saves only; normalized to recurringAssetBuys on deserialize. */
    recurringAssetBuy?: RecurringAssetBuyEntry;
    /** Aggregates successful recurring spend for one combined yearly summary per company. */
    recurringBuyYearRollup?: RecurringBuyYearRollup;

    techState: CompanyTechState;
    humanityMetrics: HumanityMetrics;

    timeVote: number;
}

export interface PublicCompanyInfo {
    id: string;
    name: string;
    industry: Industry;
    location: Location;
    /** Present for AI-controlled companies (visible to other players). */
    aiDifficulty?: 'easy' | 'medium' | 'hard';
    aiStance?: AiStance;
    status: 'active' | 'bankrupt' | 'acquired';
    valuation: number;
    sharePrice: number;
    trailingAnnualRevenue: number;
    humanEmployees: number;
    totalEmployees: number;
    majorMilestones: string[];
}
