// Game state and configuration type definitions

import type { Industry, Location, StartingTier, EndCondition, PlayerId } from './core';
import type { Company, PublicCompanyInfo } from './company';
import type { MacroState, MacroHistoryEntry, MacroHistorySnapshot } from './macro';
import type { BlackSwanEvent, GameEvent } from './events';
import type { Proposal, Alliance } from './proposals';

export interface GameConfiguration {
    maxPlayers: number;                    // 2-100
    aiPlayerCount: number;                 // 0 to (maxPlayers - 1)
    aiDifficulty: 'easy' | 'medium' | 'hard';

    // Time settings
    startDate: Date;
    endCondition: EndCondition;
    baseTimeRate: number;                  // 0-10 game-days per real second (0.1 precision)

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
    blackSwanMultiplier: number;           // 0.0 - 1.0, default 1.0

    // Victory settings
    wealthWeight: number;                  // 0.0 - 1.0, default 0.7
    humanityWeight: number;                // 0.0 - 1.0, default 0.3
}

export interface PlayerSetup {
    companyName: string;
    industry: Industry;
    location: Location;
    startingTier: StartingTier;
}

export type PlayerSlotType = 'Set' | 'AI' | 'Open';

export type AiDifficulty = 'easy' | 'medium' | 'hard';

export interface PlayerSlot {
    slotIndex: number;
    type: PlayerSlotType;
    name?: string;
    difficulty?: AiDifficulty;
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
    removeAIPlayerVotes(humanPlayerIds: Set<PlayerId>): void;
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
    /** Snapshot at start of reporting period for employee_change events */
    workforceSnapshots?: Record<string, { human: number; ai: number }>;
}

export interface GameRecord {
    gameId: string;
    status: 'PENDING' | 'ACTIVE' | 'COMPLETED';
    players: PlayerRecord[];
    gameState: GameState | null;            // null for PENDING games
    createdAt: number;
    lastUpdateAt: number;                   // Used for optimistic locking with DO storage
    lastTickAt?: number;                    // Last time tick ran (for serverless elapsed time)
    startedAt?: number;
    completedAt?: number;
    winnerCompanyId?: string;               // Set when game ends with one non-bankrupt player or by end year (most assets)
    endReason?: 'last_standing' | 'end_year' | 'tie';
    pendingConfiguration?: PendingGameConfiguration;
    gameType?: 'MULTIPLAYER' | 'AI';
    playerSetups?: Map<number, PlayerSetup>; // Map slotIndex to PlayerSetup for PENDING games
}

export interface PlayerRecord {
    playerId: string;
    companyId?: string;                    // May not exist for PENDING games
    name: string;
    isAI: boolean;
    joinedAt: number;
    slotIndex?: number;                     // Slot index in playerSlots array
}

export interface GameStateData {
    config: GameConfiguration;
    macro: MacroState;
    companies: Record<string, Company>;    // Serialized Map
    publicCompanies: Record<string, PublicCompanyInfo>;
    proposals: Record<string, Proposal>;   // Serialized Map
    alliances: Alliance[];
    // events: BlackSwanEvent[]; // Excluded - static catalog only needed server-side
    eventLog: GameEvent[];
    techMilestones: import('../techTree/techTreeMilestones').TechMilestone[];
    currentDate: string;                    // ISO string
    tickCount: number;
    timeControl: {
        baseRate: number;
        playerVotes: Record<string, number>; // Serialized Map
        actualRate: number;
    };
    macroHistory: Array<{ date: string; indicators: MacroHistorySnapshot }>; // Serialized dates
    workforceSnapshots?: Record<string, { human: number; ai: number }>;
}
