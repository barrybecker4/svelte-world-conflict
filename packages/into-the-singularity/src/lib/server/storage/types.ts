/**
 * Storage + stats types for Into the Singularity.
 *
 * Daily aggregates for the historical stats modal (counts, player names, completion analytics).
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

    // Completion analytics (in-game calendar years; sums for running averages)
    completedEndYearSum: number;
    completedEndYearCount: number;
    singularityYearSum: number;
    singularityCompletedCount: number;
    bitcoinStandardYearSum: number;
    bitcoinStandardReachedCount: number;

    /** Per–end-reason counts among games completed that calendar day. */
    endedSingularity: number;
    endedTie: number;
    endedHumanityWipeout: number;
    endedLastStanding: number;
    endedEndYear: number;
    endedAllHumansOut: number;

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
