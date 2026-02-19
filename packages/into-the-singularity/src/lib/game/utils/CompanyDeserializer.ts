// Company deserialization utilities

import type { Company } from '../types';
import { objectToMap } from './serializationUtils';
import { getPatentsForIndustry } from '../patents/patents';

/**
 * Utility class for deserializing company data structures
 */
export class CompanyDeserializer {
    /**
     * Deserialize company Maps (milestoneProgress, firstMoverBonuses, portfolio.player_companies)
     */
    static deserializeCompanyMaps(company: Company): void {
        if (company.techState?.milestoneProgress) {
            company.techState.milestoneProgress = objectToMap<string, number>(company.techState.milestoneProgress);
        }
        if (company.techState?.firstMoverBonuses) {
            company.techState.firstMoverBonuses = objectToMap<string, number>(company.techState.firstMoverBonuses);
        }
        if (company.techState?.patentProgress && !(company.techState.patentProgress instanceof Map)) {
            company.techState.patentProgress = objectToMap<string, number>(company.techState.patentProgress);
        } else if (!company.techState?.patentProgress) {
            company.techState = company.techState ?? ({} as Company['techState']);
            company.techState.patentProgress = new Map();
        }
        if (!Array.isArray(company.techState?.unlockedPatents)) {
            company.techState = company.techState ?? ({} as Company['techState']);
            const first = getPatentsForIndustry(company.industry)[0];
            company.techState.unlockedPatents = first ? [first.id] : [];
        }
        if (company.techState?.licensedMilestones && !(company.techState.licensedMilestones instanceof Map)) {
            company.techState.licensedMilestones = objectToMap<string, string[]>(
                company.techState.licensedMilestones as unknown as Record<string, string[]>
            );
        }
        if (company.portfolio?.player_companies) {
            company.portfolio.player_companies = objectToMap<string, number>(company.portfolio.player_companies);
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
