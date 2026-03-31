// Company initialization and creation

import { v4 as uuidv4 } from 'uuid';
import type {
    Company,
    PlayerSetup,
    GameConfiguration,
    DailyCosts,
    WeeklyBudget,
    CompanyTechState,
    HumanityMetrics,
    Industry
} from '$lib/game/types';
import { createEmptyHiringPlan } from '$lib/game/types';
import { STARTING_TIERS, LOCATIONS, type StartingTierConfig } from '$lib/game/constants';
import { INDUSTRY_BUDGET_PREFERENCES, getMinAdvisable } from '$lib/game/constants/industryBudgetPreferences';
import { createEmptyPortfolio } from '$lib/game/market/investments';
import {
    BASE_ANNUAL_SALARY,
    HUMAN_INFRASTRUCTURE_PERCENT,
    DAYS_PER_YEAR,
    INITIAL_PRODUCT_QUALITY_BY_TIER,
    INITIAL_BRAND_STRENGTH_BY_TIER,
    SHARES_OUTSTANDING
} from '$lib/game/constants/gameConstants';
import { getPatentsForIndustry } from '$lib/game/patents/patents';

export function drawStartingCapital(tier: StartingTierConfig): number {
    return tier.capitalRange[0] + Math.random() * (tier.capitalRange[1] - tier.capitalRange[0]);
}

export function drawStartingEmployeeCount(tier: StartingTierConfig): number {
    return Math.floor(tier.employeeRange[0] + Math.random() * (tier.employeeRange[1] - tier.employeeRange[0]));
}

export function buildInitialDailyCosts(startingEmployees: number, baseAnnualSalary: number): DailyCosts {
    const payroll = (startingEmployees * baseAnnualSalary) / DAYS_PER_YEAR;
    const infrastructure = (startingEmployees * baseAnnualSalary * HUMAN_INFRASTRUCTURE_PERCENT) / DAYS_PER_YEAR;
    return {
        payroll,
        aiServices: 0,
        infrastructure,
        debtService: 0,
        rdSpend: 0,
        marketingSpend: 0,
        total: payroll + infrastructure
    };
}

export function buildInitialWeeklyBudget(industry: Industry): WeeklyBudget {
    const prefs = INDUSTRY_BUDGET_PREFERENCES[industry];
    const engineeringPercent = getMinAdvisable(prefs.engineeringGuidance, 0);
    const manufacturingPercent = getMinAdvisable(prefs.manufacturingGuidance, 0);
    return {
        rdPercent: 20,
        marketingPercent: 15,
        engineeringPercent,
        manufacturingPercent,
        aiPayrollPercent: 0,
        hiringPlan: createEmptyHiringPlan(),
        investmentOrders: [],
        loanRequest: 0,
        loanRepayment: 0,
        stockBuybackAmount: 0
    };
}

export function buildInitialTechState(industry: Industry): CompanyTechState {
    const first = getPatentsForIndustry(industry)[0];
    return {
        cumulativeRDSpend: 0,
        rdEfficiency: 1.0,
        milestoneProgress: new Map(),
        unlockedMilestones: [],
        firstMoverBonuses: new Map(),
        rdFocus: null,
        licensedMilestones: new Map(),
        unlockedPatents: first ? [first.id] : [],
        patentProgress: new Map()
    };
}

export function buildInitialHumanityMetrics(startingEmployees: number): HumanityMetrics {
    return {
        techAcceleration: 0,
        jobsCreatedNet: startingEmployees,
        ubiContributions: 0,
        openResearch: 0,
        crisisMitigation: 0,
        survivalBonus: 0,
        massLayoffs: 0,
        workerExploitation: 0,
        crisisProfiteering: 0
    };
}

function buildCompanyRecord(
    setup: PlayerSetup,
    config: GameConfiguration,
    founderId: string,
    tier: StartingTierConfig,
    startingCapital: number,
    startingEmployees: number
): Company {
    const location = LOCATIONS[setup.location];
    const baseAnnualSalary = BASE_ANNUAL_SALARY * location.costMultiplier;
    const dailyCosts = buildInitialDailyCosts(startingEmployees, baseAnnualSalary);
    const valuation = startingCapital * 5;
    const sharesOutstanding = SHARES_OUTSTANDING;

    return {
        id: uuidv4(),
        name: setup.companyName,
        founderId,
        industry: setup.industry,
        location: setup.location,
        status: 'active',
        cash: startingCapital,
        creditLine: tier.creditLimit,
        creditUsed: 0,
        totalDebt: 0,
        dailyRevenue: 0,
        dailyCosts,
        weeklyRevenue: 0,
        trailingAnnualRevenue: startingCapital * 0.1,
        revenueGrowthRate: 0,
        valuation,
        valuationAtStartOfYear: valuation,
        sharesOutstanding,
        sharePrice: valuation / sharesOutstanding,
        profitMargin: 0,
        netWorth: startingCapital + valuation,
        marketShare: 0.003,
        productQuality: INITIAL_PRODUCT_QUALITY_BY_TIER[setup.startingTier],
        brandStrength: INITIAL_BRAND_STRENGTH_BY_TIER[setup.startingTier],
        humanEmployees: startingEmployees,
        aiEmployees: {
            assistants: 0,
            workers: 0,
            managers: 0,
            executives: 0
        },
        humanWorkforce: {
            count: startingEmployees,
            averageSalary: baseAnnualSalary
        },
        weeklyBudget: buildInitialWeeklyBudget(setup.industry),
        weeklyBudgetRemaining: startingCapital * 0.1,
        portfolio: createEmptyPortfolio(),
        techState: buildInitialTechState(setup.industry),
        humanityMetrics: buildInitialHumanityMetrics(startingEmployees),
        timeVote: config.baseTimeRate
    };
}

/**
 * Create a new company from player setup
 */
export function createCompany(setup: PlayerSetup, config: GameConfiguration, founderId: string): Company {
    const tier = STARTING_TIERS[setup.startingTier];
    const startingCapital = drawStartingCapital(tier);
    const startingEmployees = drawStartingEmployeeCount(tier);
    return buildCompanyRecord(setup, config, founderId, tier, startingCapital, startingEmployees);
}
