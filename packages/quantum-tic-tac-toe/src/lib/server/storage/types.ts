/** Error entry for daily statistics */
export interface StatsError {
    timestamp: number;
    type: string;
    message: string;
    gameId?: string;
}

/** Daily game statistics for reporting (same shape as other games for the shared stats UI) */
export interface DailyGameStats {
    date: string;

    completedGames: number;
    incompleteGames: number;
    gamesStarted: number;

    gamesWithMultipleHumans: number;
    totalHumanPlayers: number;
    totalAiPlayers: number;
    uniquePlayerNames: string[];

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
