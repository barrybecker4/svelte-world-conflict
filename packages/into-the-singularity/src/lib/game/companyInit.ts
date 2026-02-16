// Company initialization and creation

import { v4 as uuidv4 } from 'uuid';
import type { Company, PlayerSetup, GameConfiguration } from './types';
import { STARTING_TIERS, LOCATIONS } from './constants';
import { createEmptyPortfolio } from './investments';
import { BASE_ANNUAL_SALARY, INFRASTRUCTURE_PER_EMPLOYEE, DAYS_PER_YEAR } from './constants/gameConstants';
import { getPatentsForIndustry } from './patents/patents';

/**
 * Create a new company from player setup
 */
export function createCompany(
    setup: PlayerSetup,
    config: GameConfiguration,
    founderId: string
): Company {
    const tier = STARTING_TIERS[setup.startingTier];
    const location = LOCATIONS[setup.location];

    // Random starting capital within range
    const capitalRange = tier.capitalRange;
    const startingCapital = capitalRange[0] + Math.random() * (capitalRange[1] - capitalRange[0]);

    // Random starting employee count within range
    const employeeRange = tier.employeeRange;
    const startingEmployees = Math.floor(
        employeeRange[0] + Math.random() * (employeeRange[1] - employeeRange[0])
    );

    // Calculate average salary based on location
    const baseAnnualSalary = BASE_ANNUAL_SALARY * location.costMultiplier;

    const dailyCosts = {
        payroll: (startingEmployees * baseAnnualSalary) / DAYS_PER_YEAR,
        aiServices: 0,
        infrastructure: (startingEmployees * INFRASTRUCTURE_PER_EMPLOYEE * location.costMultiplier) / DAYS_PER_YEAR,
        debtService: 0,
        rdSpend: 0,
        marketingSpend: 0,
        lobbyingSpend: 0,
        total: 0,
    };
    dailyCosts.total = dailyCosts.payroll + dailyCosts.aiServices + dailyCosts.infrastructure + dailyCosts.debtService;

    const valuation = startingCapital * 5;
    const company: Company = {
        id: uuidv4(),
        name: setup.companyName,
        founderId,
        industry: setup.industry,
        location: setup.location,
        status: 'active',

        // Financials
        cash: startingCapital,
        creditLine: tier.creditLimit,
        creditUsed: 0,
        totalDebt: 0,
        dailyRevenue: 0,
        dailyCosts,
        weeklyRevenue: 0,
        trailingAnnualRevenue: startingCapital * 2,
        revenueGrowthRate: 0,
        valuation,
        valuationAtStartOfYear: valuation,
        sharesOutstanding: 1_000_000,
        sharePrice: valuation / 1_000_000,
        profitMargin: 0,
        netWorth: startingCapital + valuation - 0,

        // Market position
        marketShare: 0.01,
        productQuality: 50,
        brandStrength: 50,

        // Workforce
        humanEmployees: startingEmployees,
        aiEmployees: {
            assistants: 0,
            workers: 0,
            managers: 0,
            executives: 0,
        },
        humanWorkforce: {
            count: startingEmployees,
            averageSalary: baseAnnualSalary,
            morale: 70,
            productivity: 1.0,
            attritionRate: 0.02,
        },

        // Budget & Investments
        weeklyBudget: {
            rdPercent: 20,
            marketingPercent: 15,
            lobbyingPercent: 5,
            engineeringPercent: 0,
            manufacturingPercent: 0,
            reservePercent: 0,
            aiPayrollPercent: 0,
            hiringPlan: {
                humans: 0,
                aiAssistants: 0,
                aiWorkers: 0,
                aiManagers: 0,
                aiExecutives: 0,
            },
            investmentOrders: [],
            loanRequest: 0,
            loanRepayment: 0,
        },
        weeklyBudgetRemaining: startingCapital * 0.1,
        portfolio: createEmptyPortfolio(),

        // Tech & Metrics
        techState: {
            cumulativeRDSpend: 0,
            rdEfficiency: 1.0,
            milestoneProgress: new Map(),
            unlockedMilestones: [],
            firstMoverBonuses: new Map(),
            rdFocus: null,
            licensedMilestones: new Map(),
            unlockedPatents: (() => {
                const first = getPatentsForIndustry(setup.industry)[0];
                return first ? [first.id] : [];
            })(),
            patentProgress: new Map(),
        },
        humanityMetrics: {
            techAcceleration: 0,
            jobsCreatedNet: startingEmployees,
            ubiContributions: 0,
            openResearch: 0,
            crisisMitigation: 0,
            survivalBonus: 0,
            massLayoffs: 0,
            workerExploitation: 0,
            excessiveLobbying: 0,
            crisisProfiteering: 0,
        },

        // Time control
        timeVote: config.baseTimeRate,
    };

    return company;
}
