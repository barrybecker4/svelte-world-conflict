export interface DailyGameStats {
    date: string;
    completedGames: number;
    gamesStarted: number;
    humanWins: number;
    aiWins: number;
    draws: number;
    uniquePlayerNames: string[];
}

export function createEmptyDailyStats(date: string): DailyGameStats {
    return {
        date,
        completedGames: 0,
        gamesStarted: 0,
        humanWins: 0,
        aiWins: 0,
        draws: 0,
        uniquePlayerNames: []
    };
}
