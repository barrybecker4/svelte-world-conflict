import type { Company } from '$lib/game/types';
import type { ProposalTerms } from '$lib/game/types';
import { getPatent } from '$lib/game/patents/patents';
import { TECH_MILESTONES } from '$lib/game/techTree/techTreeMilestones';

export function licensableName(id: string): string {
    const patent = getPatent(id);
    if (patent?.name) return patent.name;
    const milestone = TECH_MILESTONES.find((x) => x.id === id);
    if (milestone?.name) return milestone.name;
    return id;
}

export function getLicensables(company: Company): string[] {
    const milestones = company.techState.unlockedMilestones ?? [];
    const patents = company.techState.unlockedPatents ?? [];
    return [...milestones, ...patents];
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
        list.push(id);
    } else {
        const index = list.indexOf(id);
        if (index >= 0) list.splice(index, 1);
    }
    return { ...terms, [key]: list };
}
