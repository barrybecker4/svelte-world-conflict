export { getAnnualRevenue, calculateAnnualRevenue, calculateDailyRevenue } from '$lib/game/company/formulas/revenue';
export { getEffectiveHumanSalary } from '$lib/game/company/formulas/salary';
export { calculateDailyCosts } from '$lib/game/company/formulas/costs';
export { calculateValuation } from '$lib/game/company/formulas/valuation';
export {
    suggestedLicenseValue,
    suggestedPatentLicenseValue,
    suggestedLicensableValue,
    suggestedBusinessUnitValue
} from '$lib/game/company/formulas/licensing';
export {
    calculateCorporateTaxes,
    getStatutoryBracketRate,
    type CorporateTaxBreakdown
} from '$lib/game/company/formulas/tax';
