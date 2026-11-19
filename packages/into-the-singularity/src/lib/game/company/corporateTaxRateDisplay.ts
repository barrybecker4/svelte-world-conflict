import { DAYS_PER_YEAR } from '#lib/game/constants/gameConstants.js';
import { getStatutoryBracketRate } from '#lib/game/company/formulas.js';
import type { Company, MacroState } from '#lib/game/types.js';

export function formatCorporateTaxRateDisplay(company: Company, macro: MacroState | null): string {
    if (macro?.corporateTaxPolicy === 'progressive') {
        let statutory = company.statutoryCorporateTaxRate;
        if (statutory == null || statutory < 0 || statutory > 1) {
            const annualRevenueEst =
                (company.trailingAnnualRevenue ?? 0) > 0
                    ? company.trailingAnnualRevenue!
                    : company.dailyRevenue * DAYS_PER_YEAR;
            const preTaxDailyCosts = company.dailyCosts.total - (company.taxesPaidDaily ?? 0);
            const annualProfitEst = annualRevenueEst - preTaxDailyCosts * DAYS_PER_YEAR;
            statutory = getStatutoryBracketRate(annualProfitEst, macro) ?? undefined;
        }
        if (statutory != null && statutory >= 0 && statutory <= 1) {
            return `${(statutory * 100).toFixed(0)}%`;
        }
        const effective = company.effectiveCorporateTaxRate;
        if (effective != null && effective >= 0 && effective <= 1) {
            return `${(effective * 100).toFixed(1)}%`;
        }
        return 'Progressive (10–40%)';
    }
    const baseRate = macro?.corporateTaxRateFlat ?? 0.15;
    return `${(baseRate * 100).toFixed(1)}%`;
}
