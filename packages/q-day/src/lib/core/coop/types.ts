import type { SchemeId } from '../types';
import type { Difficulty } from './difficulty';

export type CoopRole = 'hardware-lead' | 'node-operator' | 'security-researcher' | 'wallet-owner';

export type Archetype = 'cold-vault' | 'hardware-wallet' | 'exchange-hot' | 'lightning' | 'multisig-treasury';

export type EpochEventKind = 'backup-restored' | 'lattice-paper' | 'hash-speedup' | 'fee-spike';

export type CoopPhase = 'planning' | 'resolving' | 'won' | 'lost';

/** Lightweight coordination signals (no free-text chat). */
export type PingKind = 'focus-wallet' | 'propose-scheme' | 'need-research' | 'need-boost';

export interface CoopPing {
    id: string;
    epoch: number;
    seatIndex: number;
    seatName: string;
    kind: PingKind;
    walletId?: string;
    scheme?: SchemeId;
    detail: string;
}

export interface Wallet {
    id: string;
    label: string;
    archetype: Archetype;
    value: number;
    /** Value at game start (exposure mutates `value`). */
    startingValue: number;
    /** Cumulative value lost to quantum exposure. */
    valueLostToExposure: number;
    /** Quantum level at which unmigrated value starts decaying. */
    exposure: number;
    scheme: SchemeId;
    migrated: boolean;
    chosenScheme: SchemeId | null;
    /** Name of the seat that staged `chosenScheme` (for multiplayer coordination). */
    stagedBy?: string | null;
    /** Seat that claimed this wallet for the current epoch; only they may migrate it. */
    claimedBySeat: number | null;
    /** When true, the next Shor-loss pass skips this wallet once. */
    shielded: boolean;
    /** Epoch when migration succeeded; null if still unmigrated. */
    migratedAtEpoch: number | null;
    /** Bytes spent on this wallet's migration; 0 if unmigrated. */
    bytesSpent: number;
}

export interface PlayerSeat {
    slotIndex: number;
    name: string;
    role: CoopRole;
    isAI: boolean;
    ready: boolean;
    researchPoints: number;
    /** Node Operator boost / Wallet Owner shield used this epoch. */
    abilityUsedThisEpoch: boolean;
}

export type WarningId =
    | 'key-breaking-records'
    | 'logical-qubit-leaps'
    | 'ai-curve-shortcuts'
    | 'emergency-cert-deprecation'
    | 'harvest-now-decrypt-later'
    | 'canary-wallets-moving'
    | 'exposed-key-consolidation'
    | 'mempool-front-running'
    | 'emergency-soft-fork'
    | 'burn-vs-freeze';

export interface EpochEvent {
    epoch: number;
    kind:
        | EpochEventKind
        | 'shor-loss'
        | 'migrated'
        | 'researched'
        | 'epoch-start'
        | 'ping'
        | 'claimed'
        | 'shielded'
        | 'relay-boost'
        | 'warning';
    detail: string;
    /** Set when kind is `warning` — illustrative Q-Day road-sign id. */
    warningId?: WarningId;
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
    exposurePenalty?: number;
    tier: RunScoreTier;
    label: string;
}

export type CreditKind = 'fit' | 'speed' | 'bytes' | 'exposure' | 'unmigrated';

export interface CreditLine {
    kind: CreditKind;
    label: string;
    /** Points earned toward the composite (or 0 on loss-only lines). */
    earned: number;
    /** Points / value lost relative to an ideal play. */
    lost: number;
    detail: string;
}

export interface WalletReview {
    walletId: string;
    label: string;
    archetype: Archetype;
    schemeUsed: SchemeId;
    betterScheme: SchemeId;
    fit: number;
    bestFit: number;
    fitGap: number;
    bytesSpent: number;
    optimalBytes: number;
    migratedAtEpoch: number | null;
    startingValue: number;
    valueLostToExposure: number;
    remainingValue: number;
    migrated: boolean;
    verdict: string;
}

export interface RunReview {
    difficulty: Difficulty;
    migratedRatio: number;
    credit: CreditLine[];
    wallets: WalletReview[];
    lessons: string[];
}

export interface CoopState {
    seed: number;
    sequence: number;
    epoch: number;
    maxEpochs: number;
    quantumLevel: number;
    qDayThreshold: number;
    difficulty: Difficulty;
    wallets: Wallet[];
    blockBytesRemaining: number;
    blockBytesPerEpoch: number;
    /** Successful migrations this epoch (resets on advance). */
    migrationsThisEpoch: number;
    /** Seat names that completed a migration this epoch (for UI “used by”). */
    migrationActorsThisEpoch: string[];
    /** Cap from difficulty; null = uncapped. */
    migrationsPerEpoch: number | null;
    /** Carry leftover bytes up to blockBytesPerEpoch * this. */
    byteCarryMaxMultiple: number;
    shorLossFraction: number;
    healthCostThreshold: number | null;
    seats: PlayerSeat[];
    schemeHealth: Record<SchemeId, number>;
    log: EpochEvent[];
    phase: CoopPhase;
    lastFitBreakdown: FitBreakdown | null;
    researchPool: number;
    totalBytesSpent: number;
    /** Recent coordination pings (ring buffer). */
    pings: CoopPing[];
    runScore: RunScore | null;
    runReview: RunReview | null;
}

export type CoopAction =
    | { type: 'chooseScheme'; walletId: string; scheme: SchemeId | null; seatIndex: number }
    | { type: 'migrate'; walletId: string; seatIndex: number }
    | { type: 'research'; scheme: SchemeId; seatIndex: number }
    | { type: 'claimWallet'; walletId: string; seatIndex: number }
    | { type: 'unclaimWallet'; walletId: string; seatIndex: number }
    | { type: 'relayBoost'; seatIndex: number }
    | { type: 'shieldWallet'; walletId: string; seatIndex: number }
    | {
          type: 'ping';
          seatIndex: number;
          kind: PingKind;
          walletId?: string;
          scheme?: SchemeId;
      }
    | { type: 'markReady'; seatIndex: number }
    | { type: 'unmarkReady'; seatIndex: number }
    | { type: 'advanceEpoch' }
    | { type: 'runAiTurn' };

export const COOP_ROLES: CoopRole[] = ['hardware-lead', 'node-operator', 'security-researcher', 'wallet-owner'];

export const COOP_SCHEMES: SchemeId[] = ['schnorr', 'slh-dsa', 'shrincs', 'ml-dsa', 'falcon'];
