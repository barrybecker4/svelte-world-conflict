export interface StatsError {
    timestamp: number;
    type: string;
    message: string;
    gameId?: string;
}

/** Daily aggregates for usage-stats and optional admin charts. */
export interface DailyGameStats {
    date: string;
    completedGames: number;
    incompleteGames: number;
    gamesStarted: number;
    gamesWithMultipleHumans: number;
    totalHumanPlayers: number;
    totalAiPlayers: number;
    startedPlayerNames: string[];
    uniquePlayerNames: string[];
    errors: StatsError[];
}
