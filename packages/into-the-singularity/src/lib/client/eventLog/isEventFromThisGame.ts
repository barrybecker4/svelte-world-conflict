export function isEventFromThisGame(timestamp: Date, gameStartDate: Date | null): boolean {
    if (!gameStartDate) return true;
    if (isNaN(gameStartDate.getTime())) return true;
    return timestamp >= gameStartDate;
}
