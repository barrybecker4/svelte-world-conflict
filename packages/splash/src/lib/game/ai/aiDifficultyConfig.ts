export interface AiDifficultyConfig {
    paintChance: number;
    destroyChance: number;
    cellsPerTick: number;
    preferSteal: boolean;
    /** Ticks the AI waits before rebuilding after its structure is destroyed. */
    rebuildCooldownTicks: number;
    /** Max random column offset applied to the steal ramp each cycle (cells). */
    rampJitter: number;
}

export const DIFFICULTY: Record<'easy' | 'medium' | 'hard', AiDifficultyConfig> = {
    easy:   { paintChance: 0.35, destroyChance: 0.05, cellsPerTick: 2, preferSteal: false, rebuildCooldownTicks: 0,  rampJitter: 0 },
    medium: { paintChance: 0.55, destroyChance: 0.15, cellsPerTick: 4, preferSteal: true,  rebuildCooldownTicks: 60, rampJitter: 4 },
    hard:   { paintChance: 0.75, destroyChance: 0.35, cellsPerTick: 6, preferSteal: true,  rebuildCooldownTicks: 20, rampJitter: 2 },
};
