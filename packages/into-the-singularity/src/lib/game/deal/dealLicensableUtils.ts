import type { Company } from '#lib/game/types.js';
import type { ProposalTerms } from '#lib/game/types.js';
import { getPatent } from '#lib/game/patents/patents.js';
import { TECH_MILESTONES } from '#lib/game/techTree/techTreeMilestones.js';

export function licensableName(id: string): string {
    const patent = getPatent(id);
    if (patent?.name) return patent.name;
    const milestone = TECH_MILESTONES.find(x => x.id === id);
    if (milestone?.name) return milestone.name;
    return id;
}

export function getLicensables(company: Company): string[] {
    const milestones = company.techState.unlockedMilestones ?? [];
    const patents = company.techState.unlockedPatents ?? [];

    return [...new Set([...milestones, ...patents])].sort((left, right) => {
        const leftIsMilestone = TECH_MILESTONES.some(milestone => milestone.id === left);
        const rightIsMilestone = TECH_MILESTONES.some(milestone => milestone.id === right);

        if (leftIsMilestone !== rightIsMilestone) {
            return leftIsMilestone ? -1 : 1;
        }

        return licensableName(left).localeCompare(licensableName(right));
    });
}

export type LicenseListKey = 'licensesFromInitiator' | 'licensesFromRecipient';

export function toggleLicenseList(
    terms: ProposalTerms,
    key: LicenseListKey,
    id: string,
    checked: boolean
): ProposalTerms {
    const current = terms[key] ?? [];
    const list = [...current];
    if (checked) {
        if (!list.includes(id)) list.push(id);
    } else {
        const index = list.indexOf(id);
        if (index >= 0) list.splice(index, 1);
    }
    return { ...terms, [key]: list };
}
