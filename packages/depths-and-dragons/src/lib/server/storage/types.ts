export interface StatsError {
    timestamp: number;
    type: string;
    message: string;
    gameId?: string;
}

/** Daily aggregates for the historical stats modal. */
export interface DailyGameStats {
    date: string;

    completedGames: number;
    incompleteGames: number;
    gamesStarted: number;

    gamesWithMultipleHumans: number;
    totalHumanPlayers: number;
    totalAiPlayers: number;
    /** Human display names from games that incremented gamesStarted. */
    startedPlayerNames: string[];
    uniquePlayerNames: string[];

    errors: StatsError[];
}
