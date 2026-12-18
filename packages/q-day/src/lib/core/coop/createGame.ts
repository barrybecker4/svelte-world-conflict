import { SeededRandom } from '../random/seededRandom';
import type { SchemeId } from '../types';
import {
    DEFAULT_DIFFICULTY,
    earliestFullMigrationEpoch,
    getDifficultyPreset,
    isDifficulty,
    type Difficulty
} from './difficulty';
import { COOP_ROLES, COOP_SCHEMES, type Archetype, type CoopState, type PlayerSeat, type Wallet } from './types';

const ARCHETYPES: Archetype[] = ['cold-vault', 'hardware-wallet', 'exchange-hot', 'lightning', 'multisig-treasury'];

const LABELS: Record<Archetype, string> = {
    'cold-vault': 'Cold vault',
    'hardware-wallet': 'Hardware wallet',
    'exchange-hot': 'Exchange hot wallet',
    lightning: 'Lightning-style wallet',
    'multisig-treasury': 'Multisig treasury'
};

export interface CreateCoopOptions {
    seed: number;
    seats: Array<{ slotIndex: number; name: string; isAI: boolean }>;
    difficulty?: Difficulty;
    maxEpochs?: number;
    qDayThreshold?: number;
}

function emptyHealth(): Record<SchemeId, number> {
    const health = {} as Record<SchemeId, number>;
    for (const schemeId of COOP_SCHEMES) health[schemeId] = 100;
    return health;
}

/**
 * Floor exposure so a player who migrates every epoch under the cap can finish
 * the portfolio before Shor loss begins. Falling behind the pace still drains value.
 */
export function minExposureForPace(
    walletCount: number,
    migrationsPerEpoch: number | null,
    exposureBase: number
): number {
    const earliest = earliestFullMigrationEpoch(walletCount, migrationsPerEpoch);
    return Math.max(exposureBase, earliest + 1);
}

function buildWallets(random: SeededRandom, difficulty: Difficulty): Wallet[] {
    const { exposureBase, migrationsPerEpoch, qDayThreshold } = getDifficultyPreset(difficulty);
    const minExposure = minExposureForPace(ARCHETYPES.length, migrationsPerEpoch, exposureBase);
    // One immediate rescue, then a turn of slack to save bytes for a larger signature.
    const deadlines = ARCHETYPES.map((_, i) => (i === 0 ? exposureBase : Math.min(i + 2, qDayThreshold)));
    return ARCHETYPES.map((archetype, index) => {
        const value = 20 + random.nextInt(40);
        const exposure =
            difficulty === 'hard'
                ? deadlines.splice(random.nextInt(deadlines.length), 1)[0]!
                : minExposure + random.nextInt(4);
        return {
            id: `w${index}`,
            label: LABELS[archetype],
            archetype,
            value,
            startingValue: value,
            valueLostToExposure: 0,
            exposure,
            scheme: 'schnorr' as SchemeId,
            migrated: false,
            chosenScheme: null,
            stagedBy: null,
            claimedBySeat: null,
            shielded: false,
            migratedAtEpoch: null,
            bytesSpent: 0
        };
    });
}

function buildSeats(seatSpecs: CreateCoopOptions['seats'], random: SeededRandom): PlayerSeat[] {
    return seatSpecs.map((spec, index) => ({
        slotIndex: spec.slotIndex,
        name: spec.name,
        role: COOP_ROLES[index % COOP_ROLES.length]!,
        isAI: spec.isAI,
        ready: false,
        researchPoints: 1 + random.nextInt(2),
        abilityUsedThisEpoch: false
    }));
}

export function createCoopState(options: CreateCoopOptions): CoopState {
    const random = new SeededRandom(options.seed);
    const difficulty = isDifficulty(options.difficulty) ? options.difficulty : DEFAULT_DIFFICULTY;
    const preset = getDifficultyPreset(difficulty);
    const maxEpochs = options.maxEpochs ?? preset.maxEpochs;
    const qDayThreshold = options.qDayThreshold ?? preset.qDayThreshold;
    const wallets = buildWallets(random, difficulty);
    return {
        seed: options.seed,
        sequence: 0,
        epoch: 0,
        maxEpochs,
        quantumLevel: 0,
        qDayThreshold,
        difficulty,
        wallets,
        blockBytesRemaining: preset.blockBytesPerEpoch,
        blockBytesPerEpoch: preset.blockBytesPerEpoch,
        migrationsThisEpoch: 0,
        migrationActorsThisEpoch: [],
        migrationsPerEpoch: preset.migrationsPerEpoch,
        byteCarryMaxMultiple: preset.byteCarryMaxMultiple,
        shorLossFraction: preset.shorLossFraction,
        healthCostThreshold: preset.healthCostThreshold,
        seats: buildSeats(options.seats, random),
        schemeHealth: emptyHealth(),
        log: [
            {
                epoch: 0,
                kind: 'epoch-start',
                detail: `Migration planning begins (${preset.label}). Move value before Q-Day.`
            }
        ],
        phase: 'planning',
        lastFitBreakdown: null,
        researchPool: 2,
        totalBytesSpent: 0,
        pings: [],
        runScore: null,
        runReview: null
    };
}

/** Convenience: four AI seats for simulation tests. */
export function createFourAiGame(seed: number, difficulty?: Difficulty): CoopState {
    return createCoopState({
        seed,
        difficulty,
        seats: [
            { slotIndex: 0, name: 'AI-0', isAI: true },
            { slotIndex: 1, name: 'AI-1', isAI: true },
            { slotIndex: 2, name: 'AI-2', isAI: true },
            { slotIndex: 3, name: 'AI-3', isAI: true }
        ]
    });
}
