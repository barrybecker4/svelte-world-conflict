import type { SchemeId } from '../types';

export type CoopRole = 'hardware-lead' | 'node-operator' | 'security-researcher' | 'wallet-owner';

export type Archetype = 'cold-vault' | 'hardware-wallet' | 'exchange-hot' | 'lightning' | 'multisig-treasury';

export type EpochEventKind = 'backup-restored' | 'lattice-paper' | 'hash-speedup' | 'fee-spike';

export type CoopPhase = 'planning' | 'resolving' | 'won' | 'lost';

export interface Wallet {
    id: string;
    label: string;
    archetype: Archetype;
    value: number;
    /** Quantum level at which unmigrated value starts decaying. */
    exposure: number;
    scheme: SchemeId;
    migrated: boolean;
    chosenScheme: SchemeId | null;
}

export interface PlayerSeat {
    slotIndex: number;
    name: string;
    role: CoopRole;
    isAI: boolean;
    ready: boolean;
    researchPoints: number;
}

export interface EpochEvent {
    epoch: number;
    kind: EpochEventKind | 'shor-loss' | 'migrated' | 'epoch-start';
    detail: string;
}

export interface FitBreakdown {
    walletId: string;
    schemeId: SchemeId;
    total: number;
    parts: {
        signatureSize: number;
        keySize: number;
        stateRisk: number;
        implementationRisk: number;
        quantumSafety: number;
    };
}

export type RunScoreTier = 'textbook' | 'strong' | 'solid' | 'barely' | 'scraped';

export interface RunScore {
    total: number;
    fit: number;
    speed: number;
    byteEff: number;
    tier: RunScoreTier;
    label: string;
}

export interface CoopState {
    seed: number;
    sequence: number;
    epoch: number;
    maxEpochs: number;
    quantumLevel: number;
    qDayThreshold: number;
    wallets: Wallet[];
    blockBytesRemaining: number;
    blockBytesPerEpoch: number;
    seats: PlayerSeat[];
    schemeHealth: Record<SchemeId, number>;
    log: EpochEvent[];
    phase: CoopPhase;
    lastFitBreakdown: FitBreakdown | null;
    researchPool: number;
    totalBytesSpent: number;
    runScore: RunScore | null;
}

export type CoopAction =
    | { type: 'chooseScheme'; walletId: string; scheme: SchemeId; seatIndex: number }
    | { type: 'migrate'; walletId: string; seatIndex: number }
    | { type: 'research'; scheme: SchemeId; seatIndex: number }
    | { type: 'markReady'; seatIndex: number }
    | { type: 'advanceEpoch' }
    | { type: 'runAiTurn' };

export const COOP_ROLES: CoopRole[] = ['hardware-lead', 'node-operator', 'security-researcher', 'wallet-owner'];

export const COOP_SCHEMES: SchemeId[] = ['schnorr', 'slh-dsa', 'shrincs', 'ml-dsa', 'falcon'];
