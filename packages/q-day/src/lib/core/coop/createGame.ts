import { SeededRandom } from '../random/seededRandom';
import type { SchemeId } from '../types';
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
    maxEpochs?: number;
    qDayThreshold?: number;
}

function emptyHealth(): Record<SchemeId, number> {
    const health = {} as Record<SchemeId, number>;
    for (const schemeId of COOP_SCHEMES) health[schemeId] = 100;
    return health;
}

function buildWallets(random: SeededRandom): Wallet[] {
    return ARCHETYPES.map((archetype, index) => ({
        id: `w${index}`,
        label: LABELS[archetype],
        archetype,
        value: 20 + random.nextInt(40),
        exposure: 3 + random.nextInt(4),
        scheme: 'schnorr' as SchemeId,
        migrated: false,
        chosenScheme: null
    }));
}

function buildSeats(seatSpecs: CreateCoopOptions['seats'], random: SeededRandom): PlayerSeat[] {
    return seatSpecs.map((spec, index) => ({
        slotIndex: spec.slotIndex,
        name: spec.name,
        role: COOP_ROLES[index % COOP_ROLES.length]!,
        isAI: spec.isAI,
        ready: false,
        researchPoints: 1 + random.nextInt(2)
    }));
}

export function createCoopState(options: CreateCoopOptions): CoopState {
    const random = new SeededRandom(options.seed);
    const maxEpochs = options.maxEpochs ?? 8;
    const qDayThreshold = options.qDayThreshold ?? 8;
    const wallets = buildWallets(random);
    return {
        seed: options.seed,
        sequence: 0,
        epoch: 0,
        maxEpochs,
        quantumLevel: 0,
        qDayThreshold,
        wallets,
        blockBytesRemaining: 12000,
        blockBytesPerEpoch: 12000,
        seats: buildSeats(options.seats, random),
        schemeHealth: emptyHealth(),
        log: [
            {
                epoch: 0,
                kind: 'epoch-start',
                detail: 'Migration planning begins. Move value before Q-Day.'
            }
        ],
        phase: 'planning',
        lastFitBreakdown: null,
        researchPool: 2,
        totalBytesSpent: 0,
        runScore: null
    };
}

/** Convenience: four AI seats for simulation tests. */
export function createFourAiGame(seed: number): CoopState {
    return createCoopState({
        seed,
        seats: [
            { slotIndex: 0, name: 'AI-0', isAI: true },
            { slotIndex: 1, name: 'AI-1', isAI: true },
            { slotIndex: 2, name: 'AI-2', isAI: true },
            { slotIndex: 3, name: 'AI-3', isAI: true }
        ]
    });
}
