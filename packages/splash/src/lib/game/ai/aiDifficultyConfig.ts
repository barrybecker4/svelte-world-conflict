export interface AiDifficultyConfig {
    paintChance: number;
    destroyChance: number;
    cellsPerTick: number;
    preferSteal: boolean;
}

export const DIFFICULTY: Record<'easy' | 'medium' | 'hard', AiDifficultyConfig> = {
    easy: { paintChance: 0.35, destroyChance: 0.05, cellsPerTick: 2, preferSteal: false },
    medium: { paintChance: 0.55, destroyChance: 0.15, cellsPerTick: 4, preferSteal: true },
    hard: { paintChance: 0.75, destroyChance: 0.35, cellsPerTick: 6, preferSteal: true }
};
