import type { AiCompanyPreset, Company, Industry, Location, StartingTier } from '#lib/game/types.js';
import { BASE_ANNUAL_SALARY, DAYS_PER_YEAR, HUMAN_INFRASTRUCTURE_PERCENT } from '#lib/game/constants/gameConstants.js';
import { LOCATIONS } from '#lib/game/constants/index.js';
import { clampPortfolioBitcoinExcludedReserve } from '#lib/game/company/btcSupplyAccounting.js';

interface PresetInitializationProfile {
    industry: Industry;
    location: Location;
    startingTier: StartingTier;
    valuation: number;
    annualRevenue: number;
    sharePrice: number;
    cash: number;
    startingBitcoin?: number;
    creditLine: number;
    humanEmployees: number;
    marketShare: number;
    productQuality: number;
    brandStrength: number;
}

const BILLION = 1_000_000_000;
const TRILLION = 1_000_000_000_000;

export const AI_COMPANY_PRESET_INITIALIZATION: Record<AiCompanyPreset, PresetInitializationProfile> = {
    meta: {
        industry: 'consumer_tech',
        location: 'san_francisco',
        startingTier: 'large',
        valuation: 1.7 * TRILLION,
        annualRevenue: 165 * BILLION,
        sharePrice: 500,
        cash: 170 * BILLION,
        creditLine: 40 * BILLION,
        humanEmployees: 79_000,
        marketShare: 6.5,
        productQuality: 86,
        brandStrength: 90
    },
    google: {
        industry: 'ai_ml',
        location: 'san_francisco',
        startingTier: 'large',
        valuation: 2.1 * TRILLION,
        annualRevenue: 350 * BILLION,
        sharePrice: 170,
        cash: 210 * BILLION,
        creditLine: 50 * BILLION,
        humanEmployees: 185_000,
        marketShare: 8.4,
        productQuality: 90,
        brandStrength: 94
    },
    amazon: {
        industry: 'consumer_tech',
        location: 'new_york',
        startingTier: 'large',
        // Revenue/valuation scaled for 1.5M headcount vs eng+mfg discretionary hiring budget.
        valuation: 3.1 * TRILLION,
        annualRevenue: 1_000 * BILLION,
        sharePrice: 190,
        cash: 310 * BILLION,
        creditLine: 95 * BILLION,
        humanEmployees: 1_500_000,
        marketShare: 11.5,
        productQuality: 84,
        brandStrength: 93
    },
    strategy: {
        industry: 'finance',
        location: 'new_york',
        startingTier: 'large',
        valuation: 90 * BILLION,
        annualRevenue: 500_000_000,
        sharePrice: 1_800,
        cash: 2 * BILLION,
        startingBitcoin: 800_000,
        creditLine: 5 * BILLION,
        humanEmployees: 3_500,
        marketShare: 0.8,
        productQuality: 75,
        brandStrength: 72
    },
    nvidia: {
        industry: 'semiconductors',
        location: 'san_francisco',
        startingTier: 'large',
        valuation: 2.3 * TRILLION,
        annualRevenue: 130 * BILLION,
        sharePrice: 120,
        cash: 230 * BILLION,
        creditLine: 40 * BILLION,
        humanEmployees: 30_000,
        marketShare: 7.2,
        productQuality: 94,
        brandStrength: 89
    },
    tesla: {
        industry: 'energy',
        location: 'austin',
        startingTier: 'large',
        valuation: 720 * BILLION,
        annualRevenue: 120 * BILLION,
        sharePrice: 180,
        cash: 72 * BILLION,
        startingBitcoin: 11_509,
        creditLine: 24 * BILLION,
        humanEmployees: 140_000,
        marketShare: 4.4,
        productQuality: 82,
        brandStrength: 88
    }
};

export function applyCompanyPresetInitialization(company: Company, preset: AiCompanyPreset): void {
    const profile = AI_COMPANY_PRESET_INITIALIZATION[preset];
    const annualRevenue = profile.annualRevenue;
    const dailyRevenue = annualRevenue / DAYS_PER_YEAR;
    const locationCostMultiplier = LOCATIONS[profile.location].costMultiplier;
    const averageSalary = BASE_ANNUAL_SALARY * locationCostMultiplier;
    const payroll = (profile.humanEmployees * averageSalary) / DAYS_PER_YEAR;
    const infrastructure = (profile.humanEmployees * averageSalary * HUMAN_INFRASTRUCTURE_PERCENT) / DAYS_PER_YEAR;
    const sharesOutstanding = Math.max(1, Math.round(profile.valuation / profile.sharePrice));

    company.industry = profile.industry;
    company.location = profile.location;
    company.valuation = profile.valuation;
    company.valuationAtStartOfYear = profile.valuation;
    company.sharePrice = profile.sharePrice;
    company.sharesOutstanding = sharesOutstanding;
    company.cash = profile.cash;
    if (profile.startingBitcoin !== undefined) {
        company.portfolio.bitcoin = profile.startingBitcoin;
        company.portfolioBtcExcludedFromInGameSupply = profile.startingBitcoin;
    } else {
        company.portfolioBtcExcludedFromInGameSupply = 0;
    }
    clampPortfolioBitcoinExcludedReserve(company);
    company.creditLine = profile.creditLine;
    company.dailyRevenue = dailyRevenue;
    company.weeklyRevenue = annualRevenue / 52;
    company.trailingAnnualRevenue = annualRevenue;
    company.netWorth = profile.valuation;
    company.marketShare = profile.marketShare;
    company.productQuality = profile.productQuality;
    company.brandStrength = profile.brandStrength;
    company.humanEmployees = profile.humanEmployees;
    company.humanWorkforce.count = profile.humanEmployees;
    company.humanWorkforce.averageSalary = averageSalary;
    company.aiPresetAnnualRevenueFloor = annualRevenue;
    company.dailyCosts.payroll = payroll;
    company.dailyCosts.infrastructure = infrastructure;
    company.dailyCosts.total =
        payroll +
        infrastructure +
        (company.dailyCosts.aiServices ?? 0) +
        (company.dailyCosts.debtService ?? 0) +
        (company.dailyCosts.rdSpend ?? 0) +
        (company.dailyCosts.marketingSpend ?? 0) +
        (company.dailyCosts.taxes ?? 0);
    company.weeklyBudgetRemaining = Math.max(company.weeklyBudgetRemaining, company.cash * 0.1);
}
