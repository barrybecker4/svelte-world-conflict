import type { AiDifficulty } from '#lib/game/types.js';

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
    if (gameYear < 2025) return 65;
    if (gameYear < 2026) return 82;
    if (gameYear < 2030) return 90;
    if (gameYear < 2035) return 95;
    if (gameYear < 2045) return 98;
    return 99;
}
