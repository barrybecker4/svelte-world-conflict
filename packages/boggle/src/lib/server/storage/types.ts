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
    uniquePlayerNames: string[];

    /** Sum of valid words found across completed games (for averages). */
    totalTurns: number;
    minTurns: number;
    maxTurns: number;

    endReasons: {
        elimination: number;
        turnLimit: number;
        resignation: number;
    };
    winners: {
        human: number;
        ai: number;
        drawn: number;
    };

    errors: StatsError[];
}
