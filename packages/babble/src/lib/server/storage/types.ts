export interface StatsError {
    timestamp: number;
    type: string;
    message: string;
    gameId?: string;
}

/** Daily aggregates for the historical stats modal (aligned with shared-ui charts). */
export interface DailyGameStats {
    date: string;

    completedGames: number;
    incompleteGames: number;
    gamesStarted: number;

    gamesWithMultipleHumans: number;
    totalHumanPlayers: number;
    totalAiPlayers: number;
    /** Human display names from games that incremented gamesStarted (may not have completed). */
    startedPlayerNames: string[];
    uniquePlayerNames: string[];

    /** Sum of valid non-duplicate words found per completed game (for daily averages). */
    wordsFoundSum: number;
    /** Sum of puzzle word counts per completed game (for daily averages). */
    possibleWordsSum: number;

    errors: StatsError[];
}
