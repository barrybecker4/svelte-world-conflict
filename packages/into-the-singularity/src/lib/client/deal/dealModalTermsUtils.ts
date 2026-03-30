import type { Company, ProposalTerms } from '$lib/game/types';
import { suggestedLicensableValue } from '$lib/game/company/formulas';

export function getCrossLicenseFeeFromInitiator(currentTerms: ProposalTerms): number {
    return currentTerms.crossLicenseFeeFromInitiator ?? currentTerms.licenseFee ?? 0;
}

export function getCrossLicenseFeeFromRecipient(currentTerms: ProposalTerms): number {
    return currentTerms.crossLicenseFeeFromRecipient ?? 0;
}

export function getSuggestedLicensableTotal(ids: string[], licensor: Company | null, licensee: Company | null): number {
    if (!licensor) return 0;
    return ids.reduce((sum, id) => sum + suggestedLicensableValue(id, licensor, licensee), 0);
}
