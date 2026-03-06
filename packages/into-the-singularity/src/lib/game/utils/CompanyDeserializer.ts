// Company deserialization utilities

import type { Company } from '../types';
import { objectToMap } from './serializationUtils';
import { INDUSTRIES } from '../constants';
import { buildInitialTechState } from '../company/companyInit';

function ensureMap<K extends string | number, V>(
    value: Record<string, V> | Map<K, V> | undefined | null,
    defaultVal: Map<K, V>
): Map<K, V> {
    if (value == null) return defaultVal;
    return objectToMap(value);
}

/**
 * Utility class for deserializing company data structures
 */
export class CompanyDeserializer {
    /**
     * Deserialize company Maps (milestoneProgress, firstMoverBonuses, portfolio.player_companies)
     */
    static deserializeCompanyMaps(company: Company): void {
        if (!company.industry || !(company.industry in INDUSTRIES)) {
            throw new Error(`Invalid industry for company ${company.id}: ${company.industry}`);
        }

        const defaultTechState = buildInitialTechState(company.industry);
        company.techState = {
            ...defaultTechState,
            ...(company.techState ?? {})
        };

        const ts = company.techState;
        ts.milestoneProgress = ensureMap(ts.milestoneProgress as Record<string, number> | Map<string, number> | undefined, new Map());
        ts.firstMoverBonuses = ensureMap(ts.firstMoverBonuses as Record<string, number> | Map<string, number> | undefined, new Map());
        ts.patentProgress = ensureMap(ts.patentProgress as Record<string, number> | Map<string, number> | undefined, new Map());
        ts.licensedMilestones = ensureMap(
            ts.licensedMilestones as Record<string, string[]> | Map<string, string[]> | undefined,
            new Map()
        );

        if (!Array.isArray(ts.unlockedMilestones)) {
            ts.unlockedMilestones = [];
        }

        if (!Array.isArray(ts.unlockedPatents)) {
            ts.unlockedPatents = defaultTechState.unlockedPatents;
        }

        if (typeof ts.cumulativeRDSpend !== 'number') {
            ts.cumulativeRDSpend = 0;
        }

        if (typeof ts.rdEfficiency !== 'number') {
            ts.rdEfficiency = 1;
        }

        if (ts.rdFocus != null && typeof ts.rdFocus !== 'string') {
            ts.rdFocus = null;
        }

        if (company.portfolio?.player_companies != null) {
            company.portfolio.player_companies = ensureMap(
                company.portfolio.player_companies as Record<string, number> | Map<string, number>,
                new Map()
            );
        }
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
