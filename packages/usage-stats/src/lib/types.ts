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
    /** Barricade historical field names. */
    started?: number;
    completed?: number;
    uniquePlayerNames?: string[];
    startedPlayerNames?: string[];
    /** Platform account ids (no email). */
    uniqueRegisteredUserIds?: string[];
    /** Display names for registered seats. */
    uniqueRegisteredDisplayNames?: string[];
    registeredHumanPlayers?: number;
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
    /** Registered display names per day (subset / overlap of playerNames). */
    registeredDisplayNames: string[][];
    /** Distinct registered user ids counted that day. */
    registeredUserCounts: number[];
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
    /** Sum of distinct registered user ids per day across games. */
    registeredUserDays: number;
    totalErrors: number;
}

export interface UsageStatsResponse {
    days: number;
    dates: string[];
    dateLabels: string[];
    games: GameUsageSeries[];
    summary: UsageSummaryKpis;
}
