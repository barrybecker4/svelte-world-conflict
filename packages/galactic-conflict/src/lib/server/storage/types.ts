/**
 * Storage types for Galactic Conflict game persistence
 */
import type { Player, GalacticGameStateData, PendingGameConfiguration } from '#lib/game/entities/gameTypes.js';
import type { RematchGameStateLike } from 'multiplayer-framework/shared';

/** Game record stored in KV storage */
export interface GameRecord {
    gameId: string;
    roomCode?: string;
    hostSlotIndex?: number;
    status: 'PENDING' | 'ACTIVE' | 'COMPLETED';
    players: Player[];
    gameState?: GalacticGameStateData & RematchGameStateLike;
    createdAt: number;
    lastUpdateAt: number;
    gameType: 'MULTIPLAYER' | 'AI';
    pendingConfiguration?: PendingGameConfiguration;
    /** Sibling rematch game id; set on the COMPLETED source. */
    rematchGameId?: string;
    /** Human seats that opened a rematch lobby. */
    rematchArrivedSlots?: number[];
}

/** Error entry for daily statistics */
export interface StatsError {
    timestamp: number;
    type: string;
    message: string;
    gameId?: string;
}

/** Daily game statistics for reporting */
export interface DailyGameStats {
    date: string; // ISO date (YYYY-MM-DD)

    // Game counts
    completedGames: number; // Games that reached endResult
    incompleteGames: number; // Games abandoned (PENDING->deleted or ACTIVE without completion)
    gamesStarted: number; // Total games created

    // Player metrics
    gamesWithMultipleHumans: number; // Games with 2+ human players
    totalHumanPlayers: number; // Sum of human players across all games
    totalAiPlayers: number; // Sum of AI players across all games
    uniquePlayerNames: string[]; // Deduplicated list of human player names (uses Set internally for deduplication)
    /** Deduplicated platform account ids seen in completed/started games (no email). */
    uniqueRegisteredUserIds: string[];
    /** Display names for registered seats (may overlap uniquePlayerNames). */
    uniqueRegisteredDisplayNames: string[];
    /** Sum of human seats that had a platform userId across recorded games. */
    registeredHumanPlayers: number;

    // Duration/game details (in minutes)
    totalDurationMinutes: number; // Sum of durations (for average calculation)
    minDurationMinutes: number; // Shortest game (in minutes)
    maxDurationMinutes: number; // Longest game (in minutes)

    // Outcome breakdown
    endReasons: {
        elimination: number; // Game ended by elimination (single player remaining)
        timeLimit: number; // Game ended due to time limit expiring
        resignation: number; // Game ended due to resignation
    };
    winners: {
        human: number; // Human player victories
        ai: number; // AI victories
        drawn: number; // Draw outcomes
    };

    // Error tracking (use errors.length for count)
    errors: StatsError[];
}
