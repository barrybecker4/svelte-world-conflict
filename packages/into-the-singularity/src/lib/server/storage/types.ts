/**
 * Storage + stats types for Into the Singularity.
 *
 * Kept intentionally minimal: the historical stats UI only needs counts and player metrics.
 */

export interface StatsError {
    timestamp: number;
    type: string;
    message: string;
    gameId?: string;
}

export interface DailyGameStats {
    date: string; // YYYY-MM-DD

    // Game counts
    completedGames: number;
    incompleteGames: number;
    gamesStarted: number;

    // Player metrics
    gamesWithMultipleHumans: number;
    totalHumanPlayers: number;
    totalAiPlayers: number;
    /** Human display names from games that incremented gamesStarted (may not have completed). */
    startedPlayerNames: string[];
    uniquePlayerNames: string[];

    // Error tracking
    errors: StatsError[];
}
