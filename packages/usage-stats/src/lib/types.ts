export interface StoredStatsError {
    timestamp?: number;
    type?: string;
    message?: string;
    gameId?: string;
}

export interface StoredDailyStats {
    date?: string;
    completedGames?: number;
    incompleteGames?: number;
    gamesStarted?: number;
    uniquePlayerNames?: string[];
    startedPlayerNames?: string[];
    errors?: StoredStatsError[];
}

export interface ErrorTypeSeries {
    type: string;
    counts: number[];
}

export interface GameUsageSeries {
    id: string;
    label: string;
    color: string;
    gamesStarted: number[];
    gamesCompleted: number[];
    playerNames: string[][];
    /** Total errors per day (all types). */
    errorCounts: number[];
    /** Per-type daily counts; only types with at least one error in the range. */
    errorsByType: ErrorTypeSeries[];
}

export interface UsageSummaryKpis {
    totalGamesStarted: number;
    totalGamesCompleted: number;
    completionRate: number;
    uniquePlayerDays: number;
    totalErrors: number;
}

export interface UsageStatsResponse {
    days: number;
    dates: string[];
    dateLabels: string[];
    games: GameUsageSeries[];
    summary: UsageSummaryKpis;
}
