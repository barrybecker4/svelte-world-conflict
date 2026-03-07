import type { Company } from '../../types';
import { getMilestone } from '../../techTree/techTreeMilestones';
import { getPatent } from '../../patents/patents';

export function hasLicensable(company: Company, id: string): boolean {
    if (company.techState.unlockedMilestones.includes(id)) return true;
    if (company.techState.unlockedPatents?.includes(id)) return true;
    return false;
}

export function isValidLicensableId(id: string): boolean {
    return getMilestone(id) !== undefined || getPatent(id) !== undefined;
}

export function validateLicensableIdList(
    company: Company,
    ids: string[],
    roleLabel: string,
    duplicateError: string
): string | null {
    const seen = new Set<string>();
    for (const id of ids) {
        if (seen.has(id)) return duplicateError;
        seen.add(id);
        if (!isValidLicensableId(id)) return `Invalid patent or milestone id: ${id}`;
        if (!hasLicensable(company, id)) {
            return `${roleLabel} does not own patent or milestone: ${id}`;
        }
    }
    return null;
}
