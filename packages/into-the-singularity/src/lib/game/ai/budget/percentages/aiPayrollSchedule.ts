import type { AiDifficulty } from '$lib/game/types';

export function getAiPayrollTargetPercent(
    difficulty: AiDifficulty,
    gameYear: number,
    isAiCostEffective: boolean
): number {
    if (difficulty === 'easy') {
        if (gameYear < 2027) return 0;
        if (!isAiCostEffective) return 0;
        return 5;
    }

    if (difficulty === 'medium') {
        if (!isAiCostEffective) return 0;
        if (gameYear < 2027) return 5;
        if (gameYear < 2032) return 10 + (Math.max(0, gameYear - 2028) / 4) * 15;
        if (gameYear < 2040) return 25 + ((gameYear - 2032) / 8) * 15;
        return 40;
    }

    if (gameYear < 2024) return 0;
    if (gameYear < 2027) return 10 + ((gameYear - 2024) / 3) * 10;
    if (gameYear < 2030) return 25 + ((gameYear - 2027) / 3) * 20;
    if (gameYear < 2035) return 50 + ((gameYear - 2030) / 5) * 25;
    if (gameYear < 2045) return 79 + ((gameYear - 2035) / 10) * 20;
    return 99;
}
