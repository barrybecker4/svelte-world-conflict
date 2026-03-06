// Industry patent catalog - predefined patents per industry, unlockable via R&D in sequence

import type { Industry } from '../types';
import { PATENT_PROGRESS_FACTOR } from '../constants/gameConstants';
import { PATENTS_BY_INDUSTRY } from './patentsData';
import type { Patent } from './patentsData';

export type { Patent } from './patentsData';
export { PATENTS_BY_INDUSTRY } from './patentsData';

function getAllPatents(): Patent[] {
    const values = Object.values(PATENTS_BY_INDUSTRY);
    return values.flat();
}

export function getPatent(id: string): Patent | undefined {
    return getAllPatents().find(patent => patent.id === id);
}

export function getPatentsForIndustry(industry: Industry): Patent[] {
    return PATENTS_BY_INDUSTRY[industry] ?? [];
}

export function getNextPatentForCompany(company: {
    industry: Industry;
    techState: { unlockedPatents: string[] };
}): Patent | undefined {
    const pool = getPatentsForIndustry(company.industry);
    const unlocked = new Set(company.techState.unlockedPatents ?? []);
    return pool.find(patent => !unlocked.has(patent.id));
}

export function isPatentId(id: string): boolean {
    return getPatent(id) !== undefined;
}

/**
 * Apply R&D spending to patent progress. Progress flows to the next patent in company's industry sequence.
 * Unlocks at 100% progress. Returns the newly unlocked patent when one is discovered.
 */
export function applyRDToPatents(
    company: {
        industry: Industry;
        techState: { unlockedPatents: string[]; patentProgress: Map<string, number>; rdEfficiency: number };
    },
    rdSpend: number,
    costPerPatent: number
): Patent | undefined {
    const next = getNextPatentForCompany(company);
    if (!next) return undefined;

    const progressIncrement =
        (rdSpend / costPerPatent) * company.techState.rdEfficiency * 100 * PATENT_PROGRESS_FACTOR;
    const current = company.techState.patentProgress.get(next.id) ?? 0;
    const newProgress = Math.min(100, current + progressIncrement);
    company.techState.patentProgress.set(next.id, newProgress);

    if (newProgress >= 100) {
        company.techState.unlockedPatents.push(next.id);
        company.techState.patentProgress.delete(next.id);
        return next;
    }
    return undefined;
}
