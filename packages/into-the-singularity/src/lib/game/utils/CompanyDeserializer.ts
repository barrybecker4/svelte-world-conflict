import type { Company } from '../types';
import { ensureActiveLoansArray } from '../market/companyLoanLifecycle';
import { normalizeCompanyRecurringFields } from '../market/recurringAssetBuyWeekly';
import { objectToMap } from './serializationUtils';
import { INDUSTRIES, normalizeAiCompanyPreset, normalizeAiStance } from '../constants';
import { buildInitialTechState } from '../company/companyInit';
import { normalizeCompanyMoneyFields } from './moneyRounding';

function ensureMap<K extends string | number, V>(
    value: Record<string, V> | Map<K, V> | undefined | null,
    defaultVal: Map<K, V>
): Map<K, V> {
    if (value == null) return defaultVal;
    return objectToMap(value);
}

function ensureTechStateMaps(company: Company): void {
    const defaultTechState = buildInitialTechState(company.industry);
    company.techState = {
        ...defaultTechState,
        ...(company.techState ?? {})
    };
    const ts = company.techState;
    ts.milestoneProgress = ensureMap(
        ts.milestoneProgress as Record<string, number> | Map<string, number> | undefined,
        new Map()
    );
    ts.firstMoverBonuses = ensureMap(
        ts.firstMoverBonuses as Record<string, number> | Map<string, number> | undefined,
        new Map()
    );
    ts.patentProgress = ensureMap(
        ts.patentProgress as Record<string, number> | Map<string, number> | undefined,
        new Map()
    );
    ts.licensedMilestones = ensureMap(
        ts.licensedMilestones as Record<string, string[]> | Map<string, string[]> | undefined,
        new Map()
    );
}

function normalizeTechStatePrimitives(company: Company): void {
    const ts = company.techState;
    const defaultTechState = buildInitialTechState(company.industry);
    if (!Array.isArray(ts.unlockedMilestones)) ts.unlockedMilestones = [];
    if (!Array.isArray(ts.unlockedPatents)) ts.unlockedPatents = defaultTechState.unlockedPatents;
    if (typeof ts.cumulativeRDSpend !== 'number') ts.cumulativeRDSpend = 0;
    if (typeof ts.rdEfficiency !== 'number') ts.rdEfficiency = 1;
    if (ts.rdFocus != null && typeof ts.rdFocus !== 'string') ts.rdFocus = null;
}

/** Caller must ensure company.portfolio exists (e.g. gameStateDeserializer creates it before deserializing companies). */
function ensurePortfolioPlayerCompanies(company: Company): void {
    if (company.portfolio?.player_companies == null) return;
    company.portfolio.player_companies = ensureMap(
        company.portfolio.player_companies as Record<string, number> | Map<string, number>,
        new Map()
    );
}

function normalizeWeeklyBudgetLegacy(company: Company): void {
    const wb = company.weeklyBudget as unknown as Record<string, unknown> | undefined;
    if (!wb) return;
    delete wb.loanRequest;
    delete wb.loanRepayment;
}

export class CompanyDeserializer {
    static deserializeCompanyMaps(company: Company): void {
        if (!company.industry || !(company.industry in INDUSTRIES)) {
            throw new Error(`Invalid industry for company ${company.id}: ${company.industry}`);
        }
        ensureTechStateMaps(company);
        normalizeTechStatePrimitives(company);
        ensurePortfolioPlayerCompanies(company);
        ensureActiveLoansArray(company);
        normalizeWeeklyBudgetLegacy(company);
        if (company.isAI) {
            company.aiStance = normalizeAiStance(company.aiStance);
            company.aiCompanyPreset = normalizeAiCompanyPreset(company.aiCompanyPreset);
        }
        normalizeCompanyRecurringFields(company);
        normalizeCompanyMoneyFields(company);
    }

    /**
     * Deserialize all companies' Maps
     */
    static deserializeCompanies(companies: Map<string, Company>): void {
        for (const company of companies.values()) {
            CompanyDeserializer.deserializeCompanyMaps(company);
        }
    }
}
