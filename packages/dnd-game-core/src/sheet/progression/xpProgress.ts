/** Cumulative XP required to reach each level (5e SRD). Index 0 = level 1. */
export const XP_THRESHOLDS_BY_LEVEL: readonly number[] = [
    0, 300, 900, 2700, 6500, 14000, 23000, 34000, 48000, 64000, 85000, 100000, 120000, 140000, 165000, 195000, 225000,
    265000, 305000, 355000
];

const MAX_LEVEL = XP_THRESHOLDS_BY_LEVEL.length;

export function xpThresholdForLevel(level: number): number {
    const clamped = Math.max(1, Math.min(level, MAX_LEVEL));
    return XP_THRESHOLDS_BY_LEVEL[clamped - 1]!;
}

/** Total XP needed to reach `currentLevel + 1`, or null at max level. */
export function xpToReachLevel(currentLevel: number): number | null {
    if (currentLevel >= MAX_LEVEL) return null;
    return XP_THRESHOLDS_BY_LEVEL[currentLevel]!;
}

export function xpRemainingToNextLevel(xp: number, level: number): number | null {
    const next = xpToReachLevel(level);
    if (next === null) return null;
    return Math.max(0, next - xp);
}

/** Total XP one below the threshold to reach the next level (for level-up testing). */
export function nearLevelUpStartingXp(level: number): number {
    const next = xpToReachLevel(level);
    if (next === null) return xpThresholdForLevel(level);
    return Math.max(0, next - 1);
}

export function xpProgressTooltip(xp: number, level: number): string {
    const intro =
        'Experience points earned from adventures—combat, treasure, traps, puzzles, and other accomplishments.';

    const remaining = xpRemainingToNextLevel(xp, level);
    if (remaining === null) {
        return `${intro} Maximum level reached (${MAX_LEVEL}). No further XP required.`;
    }

    const nextLevel = Math.min(level + 1, MAX_LEVEL);
    const threshold = xpToReachLevel(level)!;
    if (remaining === 0) {
        return `${intro} Ready to advance to level ${nextLevel} (${threshold.toLocaleString()} total XP).`;
    }

    return `${intro} ${remaining.toLocaleString()} more XP needed to reach level ${nextLevel} (${threshold.toLocaleString()} total).`;
}
