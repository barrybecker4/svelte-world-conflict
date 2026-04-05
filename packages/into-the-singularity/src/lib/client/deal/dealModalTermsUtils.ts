import type { Company } from '$lib/game/types';
import { suggestedLicensableValue } from '$lib/game/company/formulas';

export {
    getCrossLicenseFeeFromInitiator,
    getCrossLicenseFeeFromRecipient
} from '$lib/game/proposals/proposalUtils';

export function getSuggestedLicensableTotal(ids: string[], licensor: Company | null, licensee: Company | null): number {
    if (!licensor) return 0;
    return ids.reduce((sum, id) => sum + suggestedLicensableValue(id, licensor, licensee), 0);
}
