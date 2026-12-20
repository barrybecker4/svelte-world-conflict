// Game state and configuration type definitions

import type { RNGState } from 'multiplayer-framework/shared';
import type {
    AiDifficulty,
    AiStance,
    AiCompanyPreset,
    Industry,
    Location,
    StartingTier,
    EndCondition,
    PlayerId
} from './core';
import type { PolicyScenarioId } from './policy';
import type { Company, PublicCompanyInfo } from './company';
import type { MacroState, MacroHistoryEntry, MacroHistorySnapshot } from './macro';
import type { BlackSwanEvent, GameEvent, SerializedGameEvent } from './events';
import type { Proposal, Alliance } from './proposals';

export interface GameConfiguration {
    maxPlayers: number; // 2-100
    aiPlayerCount: number; // 0 to (maxPlayers - 1)
    aiDifficulty: AiDifficulty;
    policyScenario?: PolicyScenarioId;

    // Time settings
    startDate: Date;
    endCondition: EndCondition;
    baseTimeRate: number; // 0-10 game-days per real second (0.1 precision)
    /** Upper bound for human time-rate votes; 10, 20, …, 50 game-days per real second. */
    maxTimeRate: number;

    // Economic settings
    startingTier: StartingTier;
    startingCapitalRange: [number, number];
    startingEmployeeRange: [number, number];

    // Asset starting prices
    initialAssetPrices: {
        stockIndex: number;
        bondIndex: number;
        goldPerOz: number;
        bitcoinPrice: number;
        realEstateIndex: number;
    };

    // Event settings
    /** Scales black swan event probability; 0 off, 1 baseline, 2 double. */
    blackSwanMultiplier: number;

    /** Scales monthly fiat/transitional inflation target noise only. Default 1. */
    inflationVolatilityMultiplier: number;

    /** Daily logistic k for passive BTC adoption (no meaningful buying). Typical ~0.0001–0.001. */
    btcPassiveAdoptionDailyK: number;

    /** Annualized BTC price volatility at game start (fraction of price); typical ~0.73. */
    bitcoinInitialAnnualVolatility: number;
    /**
     * How strongly volatility falls as Bitcoin adoption rises: scales the `(1 − adoption/200)` term (0–1).
     */
    bitcoinVolatilityAdoptionReduction: number;

    /** Multiplier for dystopia-catalog black swan events and related cascade odds; 1 baseline, 0.1–10. */
    negativeOutcomeBias: number;

    /**
     * Ambient flavor events (bulletins, not black swans). When false, `generatePeriodicEvents` is a no-op.
     */
    ambientEventsEnabled?: boolean;
    /** Baseline daily Bernoulli p for world-style bulletins before macro stress scaling. */
    ambientWorldEventDailyP?: number;
    /** Baseline daily Bernoulli p for macro metric bulletins before macro stress scaling. */
    ambientMacroBulletinDailyP?: number;
    /** Scales how much unemployment / inflation / fear / instability raise ambient rates (0 = off). */
    ambientEventStressSensitivity?: number;

    // Victory settings
    wealthWeight: number; // 0.0 - 1.0, default 0.7
    humanityWeight: number; // 0.0 - 1.0, default 0.3

    // Policy decision vote timeout (real time)
    policyVoteTimeoutMs?: number; // 0 (no vote) or 30_000 - 300_000 (30s - 5m), default 60_000
}

export interface PlayerSetup {
    companyName: string;
    industry: Industry;
    location: Location;
    startingTier: StartingTier;
}

export type PlayerSlotType = 'Set' | 'AI' | 'Open' | 'Off' | 'Disabled';

export type { AiDifficulty, AiStance, AiCompanyPreset } from './core';

export interface PlayerSlot {
    slotIndex: number;
    type: PlayerSlotType;
    name?: string;
    difficulty?: AiDifficulty;
    stance?: AiStance;
    aiCompanyPreset?: AiCompanyPreset;
    customName?: string;
    defaultName?: string;
}

export interface PendingGameConfiguration {
    playerSlots: PlayerSlot[];
    settings: GameConfiguration;
}

export interface TimeControl {
    baseRate: number;
    playerVotes: Map<PlayerId, number>;
    calculateActualRate(humanPlayerIds?: Set<PlayerId>): number;
    setPlayerVote(playerId: PlayerId, rate: number): void;
    removePlayerVote(playerId: PlayerId): void;
    getDaysToProcess(elapsedSeconds: number, humanPlayerIds?: Set<PlayerId>): number;
}

export interface GameState {
    config: GameConfiguration;
    macro: MacroState;
    companies: Map<string, Company>;
    events: BlackSwanEvent[];
    eventLog: GameEvent[];
    proposals: Map<string, Proposal>;
    alliances: Alliance[];
    techMilestones: import('../techTree/techTreeMilestones').TechMilestone[];
    currentDate: Date;
    tickCount: number;
    timeControl: TimeControl;
    macroHistory: MacroHistoryEntry[];
    /**
     * Serialized PRNG state for deterministic simulation rolls (`RandomNumberGenerator` from multiplayer-framework).
     * Assigned at game creation from `gameId`; advanced on saves after tick/policy rolls.
     */
    simulationRng?: RNGState;
    /**
     * From serialized snapshots (API/WS). Prefer for UI "actual" rate so all clients match the server.
     * Cleared when local time votes are adjusted without a matching server snapshot.
     */
    serverActualTimeRate?: number;
    /**
     * Monotonic sequence number incremented by `reduceSingularity` for every applied action.
     * Persisted alongside game state; used by `SingularitySyncClient` for gap detection.
     */
    actionSeq?: number;
    /**
     * Fractional-day accumulator carried across ticks. Moved from ephemeral `ActiveLoopEntry`
     * to persisted state so the reducer is self-contained for simulation steps (ADR 0009).
     */
    simulationAccumulatedDays?: number;
    /** Optional sim phase; rematch treats `finished` like COMPLETED. */
    phase?: string;
}

export interface GameRecord {
    gameId: string;
    roomCode?: string;
    status: 'PENDING' | 'ACTIVE' | 'COMPLETED';
    players: PlayerRecord[];
    gameState: GameState | null; // null for PENDING games
    createdAt: number;
    lastUpdateAt: number; // Used for optimistic locking with DO storage
    lastTickAt?: number; // Last time tick ran (for serverless elapsed time)
    startedAt?: number;
    completedAt?: number;
    winnerCompanyId?: string; // Set when game ends with one non-bankrupt player or by end year (most assets)
    endReason?: 'last_standing' | 'end_year' | 'tie' | 'singularity' | 'humanity_wipeout' | 'all_humans_out';
    pendingConfiguration?: PendingGameConfiguration;
    gameType?: 'MULTIPLAYER' | 'AI';
    playerSetups?: Map<number, PlayerSetup>; // Map slotIndex to PlayerSetup for PENDING games
    rematchGameId?: string;
    rematchArrivedSlots?: number[];
}

export interface PlayerRecord {
    playerId: string;
    userId?: string | null;
    companyId?: string; // May not exist for PENDING games
    name: string;
    isAI: boolean;
    joinedAt: number;
    slotIndex?: number; // Slot index in playerSlots array
}

export interface GameStateData {
    config: GameConfiguration;
    macro: MacroState;
    companies: Record<string, Company>; // Serialized Map
    publicCompanies: Record<string, PublicCompanyInfo>;
    proposals: Record<string, Proposal>; // Serialized Map
    alliances: Alliance[];
    /** Optional for deserialization input; server restores from catalog when absent */
    events?: BlackSwanEvent[];
    eventLog: SerializedGameEvent[];
    techMilestones: import('../techTree/techTreeMilestones').TechMilestone[];
    currentDate: string; // ISO string
    tickCount: number;
    timeControl: {
        baseRate: number;
        playerVotes: Record<string, number>; // Serialized Map
        actualRate: number;
    };
    macroHistory: Array<{ date: string; indicators: MacroHistorySnapshot }>; // Serialized dates
    simulationRng?: RNGState;
    /** Action-sync sequence number — see `GameState.actionSeq`. */
    actionSeq?: number;
    /** Persisted fractional-day accumulator — see `GameState.simulationAccumulatedDays`. */
    simulationAccumulatedDays?: number;
    phase?: string;
}
