import type { Company } from '#lib/game/types.js';
import { suggestedLicensableValue } from '#lib/game/company/formulas.js';

export { getCrossLicenseFeeFromInitiator, getCrossLicenseFeeFromRecipient } from '#lib/game/proposals/proposalUtils.js';

export function getSuggestedLicensableTotal(ids: string[], licensor: Company | null, licensee: Company | null): number {
    if (!licensor) return 0;
    return ids.reduce((sum, id) => sum + suggestedLicensableValue(id, licensor, licensee), 0);
}
