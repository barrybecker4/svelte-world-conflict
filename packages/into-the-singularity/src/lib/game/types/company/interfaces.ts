import type { AiDifficulty, AiStance, AiCompanyPreset, Industry, Location } from '../core';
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
    stockBuybackAmount?: number;
    /**
     * 0..100, % of R&D spend routed to safety research (vs capability research).
     * Safety bucket increments `Company.safetyScore` and skips milestone progress.
     * Default 0 (all R&D dollars go to capability) when absent.
     */
    rdSafetyShare?: number;
}

/** Amortizing corporate loan; weekly payment is fixed at origination. */
export interface CompanyLoan {
    id: string;
    /** Whole USD (principal). */
    principalRemaining: number;
    originalPrincipal: number;
    /** Annual rate; fractional (e.g. 0.05). */
    annualRate: number;
    /** Whole USD per week. */
    weeklyPayment: number;
    weeksRemaining: number;
    termYears: number;
}

/** Daily cost lines in whole USD; integer at rest after tick/normalize. */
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
    /** Whole USD; integer at rest after normalize. */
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
    jobsCreatedNet: number;
    massLayoffs: number;
}

export interface BankruptcyCause {
    type: 'player_action' | 'other_player_action' | 'macro_event' | 'market_forces';
    description: string;
    details?: {
        actionType?: string;
        playerName?: string;
        eventName?: string;
        eventType?: string;
        mechanism?: 'valuation_zero' | 'share_price_delisting';
        rawValuation?: number;
        previousValuation?: number;
        sharePrice?: number;
        baselineSharePrice?: number;
        minSharePriceThreshold?: number;
        annualOperatingCosts?: number;
        cash?: number;
        netCash?: number;
        dailyRevenue?: number;
        portfolioValue?: number;
        sharePriceToBaselineRatio?: number;
    };
}

export interface Company {
    id: string;
    name: string;
    founderId: string;
    industry: Industry;
    isAI?: boolean;
    aiDifficulty?: AiDifficulty;
    aiStance?: AiStance;
    aiCompanyPreset?: AiCompanyPreset;
    /**
     * Real-world AI presets only. Operating revenue uses `max(TAM formula, this floor)` so megacap
     * headcount/trailing revenue stay consistent (the raw TAM×share formula caps far below trillion-scale revenue).
     */
    aiPresetAnnualRevenueFloor?: number;
    aiState?: {
        bitcoinStandardConversionCompleted?: boolean;
    };
    location: Location;
    status: 'active' | 'bankrupt' | 'acquired';
    bankruptcyCause?: BankruptcyCause;
    acquiredByCompanyId?: string;

    /** Whole USD; integer at rest after tick/normalize. */
    cash: number;
    creditLine: number;
    creditUsed: number;
    totalDebt: number;
    dailyRevenue: number;
    dailyCosts: DailyCosts;
    weeklyRevenue: number;
    trailingAnnualRevenue: number;
    /** Growth rate; fractional. */
    revenueGrowthRate: number;
    valuation: number;
    valuationAtStartOfYear: number;
    sharePriceAtBtcTransition?: number;
    /** Share count; whole units at rest after normalize. */
    sharesOutstanding: number;
    /** Per-share price; may be fractional (valuation / shares). */
    sharePrice: number;
    /** Ratio; fractional. */
    profitMargin: number;
    /** Whole USD; integer at rest after tick/normalize. */
    netWorth: number;

    /** Whole USD per day when set. */
    taxesPaidDaily?: number;
    effectiveCorporateTaxRate?: number;
    /** When progressive: statutory bracket rate (0.1, 0.25, 0.4) for stable display. */
    statutoryCorporateTaxRate?: number;

    marketShare: number;
    productQuality: number;
    brandStrength: number;

    /** Headcount; whole units at rest after normalize. */
    humanEmployees: number;
    aiEmployees: AIEmployeeCounts;
    humanWorkforce: HumanWorkforce;

    weeklyBudget: WeeklyBudget;
    /** Whole USD discretionary remaining; integer at rest after normalize. */
    weeklyBudgetRemaining: number;
    portfolio: Portfolio;
    /**
     * BTC held in `portfolio.bitcoin` that should not count against in-game allocable supply / utilization.
     * Used for preset "real world treasury" seeding; decreases as BTC is sold/transferred.
     */
    portfolioBtcExcludedFromInGameSupply?: number;

    /** Human weekly auto-buy on Markets; one entry per asset. */
    recurringAssetBuys?: RecurringAssetBuyEntry[];
    /** @deprecated Loaded from old saves only; normalized to recurringAssetBuys on deserialize. */
    recurringAssetBuy?: RecurringAssetBuyEntry;
    /** Aggregates successful recurring spend for one combined yearly summary per company. */
    recurringBuyYearRollup?: RecurringBuyYearRollup;

    techState: CompanyTechState;
    humanityMetrics: HumanityMetrics;

    timeVote: number;

    /** Amortizing loans; totalDebt and creditUsed are derived from principal remaining. */
    activeLoans?: CompanyLoan[];

    /**
     * 0..7, percent of weekly net income paid out to shareholders each weekly tick.
     * Default 0 (no dividend). Server-side validation clamps to [0, 7] and
     * forces 0 when the company is in distress (see action handler).
     */
    dividendRate?: number;

    /**
     * 0..100, exponentially decaying stock of past safety-research investment.
     * Increases when R&D spend is routed via `WeeklyBudget.rdSafetyShare`,
     * decays toward 0 each weekly tick. Drives `ai_safety_incident` probability
     * and severity, plus industry-aggregate macro feedback.
     */
    safetyScore?: number;
    /** Whole USD; lifetime sum of safety-bucket R&D spend, for ledger/audits. */
    cumulativeSafetyResearch?: number;
}

export interface PublicCompanyInfo {
    id: string;
    name: string;
    industry: Industry;
    location: Location;
    /** Present for AI-controlled companies (visible to other players). */
    aiDifficulty?: AiDifficulty;
    aiStance?: AiStance;
    aiCompanyPreset?: AiCompanyPreset;
    status: 'active' | 'bankrupt' | 'acquired';
    /** Whole USD at rest after normalize. */
    valuation: number;
    sharePrice: number;
    /** Whole USD annual run-rate at rest after normalize. */
    trailingAnnualRevenue: number;
    humanEmployees: number;
    totalEmployees: number;
    majorMilestones: string[];
}
