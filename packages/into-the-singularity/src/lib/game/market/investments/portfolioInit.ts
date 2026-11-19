import type { Company, Portfolio } from '#lib/game/types.js';
import { createEmptyPortfolio } from './portfolio';

export function ensurePortfolio(company: Company): Portfolio {
    if (!company.portfolio || typeof company.portfolio !== 'object') {
        company.portfolio = createEmptyPortfolio();
    }
    return company.portfolio as Portfolio;
}
