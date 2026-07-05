export interface StatsError {
    timestamp: number;
    type: string;
    message: string;
    gameId?: string;
}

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
    /** Games started, broken down by grid size. */
    gamesPlayed4x4: number;
    gamesPlayed9x9: number;
    gamesPlayed16x16: number;
    /** Games started, broken down by play mode. */
    gamesPlayedCompetitive: number;
    gamesPlayedCollaborative: number;
    /** Sum of completion times (ms) for completed games by grid size. */
    completionTimeMsSum4x4: number;
    completionTimeMsSum9x9: number;
    completionTimeMsSum16x16: number;
    /** Completed games with a valid completion time, by grid size. */
    completedGames4x4: number;
    completedGames9x9: number;
    completedGames16x16: number;
    /** Sum of named player counts across started games (for daily average). */
    startedPlayerCountSum: number;
    errors: StatsError[];
}
