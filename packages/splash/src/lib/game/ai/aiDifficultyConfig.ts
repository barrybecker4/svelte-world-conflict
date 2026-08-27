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
    /** Clear foreign walls under own spigot before stealing. */
    defendOwnStream: boolean;
    /**
     * Fill empty cells along a continuous sealed ramp (top-first) instead of
     * sparsely sampling spine points — prevents leaky dashed diagonals.
     */
    sealStealRamp: boolean;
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
        eraseDivertCorridor: false,
        defendOwnStream: false,
        sealStealRamp: false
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
        eraseDivertCorridor: false,
        defendOwnStream: false,
        sealStealRamp: false
    },
    hard: {
        paintChance: 1,
        destroyChance: 0.12,
        cellsPerTick: 14,
        preferSteal: true,
        rebuildCooldownTicks: 8,
        rampJitter: 0,
        catchLipHalfWidth: 4,
        rampHalfWidth: 3,
        cycleRivalTargets: true,
        eraseDivertCorridor: true,
        defendOwnStream: true,
        sealStealRamp: true
    }
};
