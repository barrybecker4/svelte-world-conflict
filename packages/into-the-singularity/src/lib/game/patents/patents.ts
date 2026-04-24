// Industry patent catalog - predefined patents per industry, unlockable via R&D in sequence

import type { Industry } from '../types';
import {
    PATENT_PROGRESS_FACTOR,
    PATENT_PROGRESS_MULTIPLIER_BY_CATALOG_INDEX,
    PATENT_MAX_WEEKLY_PROGRESS_PERCENT,
    PATENT_EARLY_ERA_RAMP_YEARS,
    PATENT_EARLY_ERA_START_MULTIPLIER
} from '../constants/gameConstants';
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

const MS_PER_YEAR = 365.25 * 24 * 60 * 60 * 1000;

/** Linear ramp from {@link PATENT_EARLY_ERA_START_MULTIPLIER} (at/near start) to 1.0 after ramp years. */
export function getPatentProgressGameAgeMultiplier(currentDate: Date, gameStartDate: Date): number {
    if (PATENT_EARLY_ERA_RAMP_YEARS <= 0) return 1;
    const years = Math.max(0, (currentDate.getTime() - gameStartDate.getTime()) / MS_PER_YEAR);
    const t = Math.min(1, years / PATENT_EARLY_ERA_RAMP_YEARS);
    return PATENT_EARLY_ERA_START_MULTIPLIER + (1 - PATENT_EARLY_ERA_START_MULTIPLIER) * t;
}

function getCatalogProgressPaceForPatent(company: { industry: Industry }, patent: { id: string }): number {
    const pool = getPatentsForIndustry(company.industry);
    const idx = pool.findIndex(p => p.id === patent.id);
    if (idx < 0) return 1;
    const m = PATENT_PROGRESS_MULTIPLIER_BY_CATALOG_INDEX;
    return m[Math.min(idx, m.length - 1)] ?? 1;
}

function computePatentProgressIncrement(
    rdSpend: number,
    costPerPatent: number,
    rdEfficiency: number,
    catalogPace: number
): number {
    return (rdSpend / costPerPatent) * rdEfficiency * 100 * PATENT_PROGRESS_FACTOR * catalogPace;
}

export type ApplyPatentRDContext = {
    currentDate: Date;
    gameStartDate: Date;
};

function applyProgressAndMaybeUnlock(
    company: {
        techState: { unlockedPatents: string[]; patentProgress: Map<string, number> };
    },
    next: Patent,
    progressIncrement: number
): Patent | undefined {
    const current = company.techState.patentProgress.get(next.id) ?? 0;
    const newProgress = Math.min(100, current + progressIncrement);
    company.techState.patentProgress.set(next.id, newProgress);

    if (newProgress < 100) return undefined;

    company.techState.unlockedPatents.push(next.id);
    company.techState.patentProgress.delete(next.id);
    return next;
}

export function applyRDToPatents(
    company: {
        industry: Industry;
        techState: { unlockedPatents: string[]; patentProgress: Map<string, number>; rdEfficiency: number };
    },
    rdSpend: number,
    costPerPatent: number,
    context?: ApplyPatentRDContext
): Patent | undefined {
    const next = getNextPatentForCompany(company);
    if (!next) return undefined;

    const catalogPace = getCatalogProgressPaceForPatent(company, next);
    let progressIncrement = computePatentProgressIncrement(
        rdSpend,
        costPerPatent,
        company.techState.rdEfficiency,
        catalogPace
    );
    if (context) {
        progressIncrement *= getPatentProgressGameAgeMultiplier(context.currentDate, context.gameStartDate);
    }
    progressIncrement = Math.min(PATENT_MAX_WEEKLY_PROGRESS_PERCENT, progressIncrement);
    return applyProgressAndMaybeUnlock(company, next, progressIncrement);
}
