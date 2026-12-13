export type Difficulty = 'easy' | 'standard' | 'hard';

export interface DifficultyPreset {
    id: Difficulty;
    label: string;
    blurb: string;
    maxEpochs: number;
    qDayThreshold: number;
    blockBytesPerEpoch: number;
    /** Max successful migrations per epoch; null = uncapped (Easy). */
    migrationsPerEpoch: number | null;
    /** Unused bytes carry into next epoch up to this multiple of blockBytesPerEpoch. */
    byteCarryMaxMultiple: number;
    /**
     * Base exposure offset used when building wallets (Easy uses 3).
     * Actual wallet exposure is floored so an on-pace full migration under
     * `migrationsPerEpoch` can finish before Shor loss starts.
     */
    exposureBase: number;
    /** Fraction of wallet value lost each epoch after exposure (Easy 0.25). */
    shorLossFraction: number;
    /** Hard: inflate migration cost when scheme health is below this. */
    healthCostThreshold: number | null;
}

export const DIFFICULTY_PRESETS: Record<Difficulty, DifficultyPreset> = {
    easy: {
        id: 'easy',
        label: 'Easy',
        blurb: 'Learn the board — no migration cap, generous block bytes.',
        maxEpochs: 8,
        qDayThreshold: 8,
        blockBytesPerEpoch: 12_000,
        migrationsPerEpoch: null,
        byteCarryMaxMultiple: 1,
        exposureBase: 3,
        shorLossFraction: 0.25,
        healthCostThreshold: null
    },
    standard: {
        id: 'standard',
        label: 'Standard',
        blurb: 'One migration per epoch; tight bytes — save, boost, or research.',
        maxEpochs: 8,
        qDayThreshold: 6,
        blockBytesPerEpoch: 7_000,
        migrationsPerEpoch: 1,
        byteCarryMaxMultiple: 2,
        exposureBase: 1,
        shorLossFraction: 0.4,
        healthCostThreshold: 80
    },
    hard: {
        id: 'hard',
        label: 'Hard',
        blurb: 'One migration per epoch; leaner bytes and earlier Q-Day.',
        maxEpochs: 6,
        qDayThreshold: 5,
        blockBytesPerEpoch: 5_500,
        migrationsPerEpoch: 1,
        byteCarryMaxMultiple: 2,
        exposureBase: 1,
        shorLossFraction: 0.5,
        healthCostThreshold: 70
    }
};

export const DEFAULT_DIFFICULTY: Difficulty = 'easy';
export const UI_DEFAULT_DIFFICULTY: Difficulty = 'standard';

export function isDifficulty(value: unknown): value is Difficulty {
    return value === 'easy' || value === 'standard' || value === 'hard';
}

export function getDifficultyPreset(difficulty: Difficulty | undefined | null): DifficultyPreset {
    if (difficulty && isDifficulty(difficulty)) return DIFFICULTY_PRESETS[difficulty];
    return DIFFICULTY_PRESETS[DEFAULT_DIFFICULTY];
}

/** Earliest epoch a full portfolio migration can finish under the per-epoch cap. */
export function earliestFullMigrationEpoch(walletCount: number, migrationsPerEpoch: number | null): number {
    if (walletCount <= 0) return 0;
    if (migrationsPerEpoch === null || migrationsPerEpoch <= 0) return 0;
    return Math.max(0, Math.ceil(walletCount / migrationsPerEpoch) - 1);
}
