import type { BudgetGuidance } from './preferences';

const BONUS_THRESHOLD_BOOST = 0.04;

function bonusFromAboveBonusThreshold(): number {
    return BONUS_THRESHOLD_BOOST;
}

function bonusFromAboveOptimal(value: number, optimal: number): number {
    return -((value - optimal) / 100) * 0.015;
}

function bonusFromBandBetweenMinAdvisableAndOptimal(
    value: number,
    minimumAdvisable: number,
    optimal: number,
    maxBonus: number
): number {
    if (optimal <= minimumAdvisable) {
        throw new Error(
            `BudgetGuidance requires optimal (${optimal}) > minimumAdvisable (${minimumAdvisable})`
        );
    }

    const center = (minimumAdvisable + optimal) / 2;
    const distance = Math.abs(value - center);
    const maxDistance = (optimal - minimumAdvisable) / 2;
    return (1 - distance / maxDistance) * maxBonus;
}

export function computeGuidanceBonus(value: number, guidance: BudgetGuidance, maxBonus: number): number {
    const [, minimumAdvisable, optimal, bonusThreshold] = guidance;
    if (value >= bonusThreshold) {
        return bonusFromAboveBonusThreshold();
    }

    if (value > optimal) {
        return bonusFromAboveOptimal(value, optimal);
    }

    if (value < minimumAdvisable) {
        return 0;
    }

    return bonusFromBandBetweenMinAdvisableAndOptimal(value, minimumAdvisable, optimal, maxBonus);
}
