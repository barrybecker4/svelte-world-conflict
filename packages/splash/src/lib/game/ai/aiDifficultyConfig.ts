export interface AiDifficultyConfig {
    paintChance: number;
    destroyChance: number;
    cellsPerTick: number;
    preferSteal: boolean;
    /** Ticks the AI waits before rebuilding after its structure is destroyed. */
    rebuildCooldownTicks: number;
    /** Max random column offset applied to the steal ramp each cycle (cells). */
    rampJitter: number;
    /** Half-width of the top catch lip under the target spigot (cells). */
    catchLipHalfWidth: number;
    /** Extra cells beside the diagonal spine toward the AI's hole. */
    rampHalfWidth: number;
    /** Rotate steal target among all rivals instead of nearest-only. */
    cycleRivalTargets: boolean;
    /** Destroy along the divert corridor instead of near-hole scatter. */
    eraseDivertCorridor: boolean;
}

export const DIFFICULTY: Record<'easy' | 'medium' | 'hard', AiDifficultyConfig> = {
    easy: {
        paintChance: 0.35,
        destroyChance: 0.05,
        cellsPerTick: 2,
        preferSteal: false,
        rebuildCooldownTicks: 0,
        rampJitter: 0,
        catchLipHalfWidth: 1,
        rampHalfWidth: 0,
        cycleRivalTargets: false,
        eraseDivertCorridor: false
    },
    medium: {
        paintChance: 0.55,
        destroyChance: 0.15,
        cellsPerTick: 4,
        preferSteal: true,
        rebuildCooldownTicks: 60,
        rampJitter: 4,
        catchLipHalfWidth: 2,
        rampHalfWidth: 1,
        cycleRivalTargets: false,
        eraseDivertCorridor: false
    },
    hard: {
        paintChance: 0.9,
        destroyChance: 0.3,
        cellsPerTick: 8,
        preferSteal: true,
        rebuildCooldownTicks: 8,
        rampJitter: 2,
        catchLipHalfWidth: 3,
        rampHalfWidth: 2,
        cycleRivalTargets: true,
        eraseDivertCorridor: true
    }
};
