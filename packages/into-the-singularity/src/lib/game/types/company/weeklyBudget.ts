import type { HiringPlan, WeeklyBudget } from './interfaces';

/** The four discretionary line items; reserve is 100 minus their sum (aiPayrollPercent is separate). */
export type DiscretionaryBudgetPercents = Pick<
    WeeklyBudget,
    'rdPercent' | 'marketingPercent' | 'engineeringPercent' | 'manufacturingPercent'
>;

function assertFiniteNonNegative(name: string, value: number): void {
    if (!Number.isFinite(value)) {
        throw new Error(`getReservePercent: ${name} must be finite`);
    }
    if (value < 0) {
        throw new Error(`getReservePercent: ${name} must be >= 0`);
    }
}

export function getReservePercent(wb: DiscretionaryBudgetPercents): number {
    const { rdPercent, marketingPercent, engineeringPercent, manufacturingPercent } = wb;
    assertFiniteNonNegative('rdPercent', rdPercent);
    assertFiniteNonNegative('marketingPercent', marketingPercent);
    assertFiniteNonNegative('engineeringPercent', engineeringPercent);
    assertFiniteNonNegative('manufacturingPercent', manufacturingPercent);
    const sum = rdPercent + marketingPercent + engineeringPercent + manufacturingPercent;
    if (sum > 100) {
        throw new Error(
            `getReservePercent: discretionary percents sum to ${sum} (> 100); rd/marketing/engineering/manufacturing must total at most 100`
        );
    }
    return 100 - sum;
}

export function createEmptyHiringPlan(): HiringPlan {
    return {
        humans: 0,
        aiAssistants: 0,
        aiWorkers: 0,
        aiManagers: 0,
        aiExecutives: 0
    };
}
