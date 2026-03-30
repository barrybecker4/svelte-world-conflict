/**
 * Simulation calendar date from client game state. No wall-clock fallback.
 */
export function getGameCurrentDate(gameStateData: { currentDate: Date }): Date {
    return gameStateData.currentDate;
}

export function getCalendarYearFromGameDate(currentDate: Date): number | null {
    const y = currentDate.getFullYear();
    return Number.isFinite(y) ? y : null;
}
