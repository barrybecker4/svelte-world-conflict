import type { Company, MacroState } from '#lib/game/types.js';
import { LOCATIONS } from '#lib/game/constants/index.js';
import { BASE_ANNUAL_SALARY } from '#lib/game/constants/gameConstants.js';
import { applyMonetaryStandardToDollarAmount } from '#lib/game/company/monetary/monetaryStandard.js';

function applyMonetaryStandardToSalary(salaryInDollars: number, macro: MacroState): number {
    return applyMonetaryStandardToDollarAmount(salaryInDollars, macro);
}

export function getEffectiveHumanSalary(company: Company, macro: MacroState): number {
    const location = LOCATIONS[company.location];
    let salary = BASE_ANNUAL_SALARY * location.costMultiplier;
    salary = applyMonetaryStandardToSalary(salary, macro);

    const highInflation = (macro.inflationRate ?? 0) > 0.08;
    const unemploymentCoefficient = highInflation ? 0.15 : 0.3;
    const unemploymentFloor = highInflation ? 0.85 : 0.7;
    const baseMultiplier = 1 - macro.unemploymentRate * unemploymentCoefficient;
    const scarcityBonus = macro.unemploymentRate < 0.05 ? (0.05 - macro.unemploymentRate) * 2 : 0;

    let effectiveMultiplier = Math.max(unemploymentFloor, baseMultiplier + scarcityBonus);
    const laborScarcity = macro.humanLaborScarcityMultiplier ?? 1;
    if (laborScarcity > 1) {
        effectiveMultiplier = Math.max(1, effectiveMultiplier);
    }

    return salary * effectiveMultiplier * laborScarcity;
}
