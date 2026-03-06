export function buildTimeRateVoteRequestBody(playerId: string, rate: number): string {
    return JSON.stringify({
        action: 'time_vote',
        playerId,
        data: { rate }
    });
}
