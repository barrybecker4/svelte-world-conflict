export interface StoredDailyStats {
    date?: string;
    completedGames?: number;
    incompleteGames?: number;
    gamesStarted?: number;
    uniquePlayerNames?: string[];
    startedPlayerNames?: string[];
    errors?: unknown[];
}

export interface GameUsageSeries {
    id: string;
    label: string;
    color: string;
    gamesPlayed: number[];
    playerNames: string[][];
    errorCounts: number[];
}

export interface UsageSummaryKpis {
    totalGamesPlayed: number;
    totalGamesStarted: number;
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
