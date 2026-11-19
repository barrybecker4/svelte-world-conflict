import type { PlayerId, TimeControl } from '#lib/game/types.js';

function getVotesFromHumanPlayers(playerVotes: Map<PlayerId, number>, humanPlayerIds: Set<PlayerId>): number[] {
    const entries = Array.from(playerVotes.entries());
    const votes: number[] = [];
    for (const [playerId, rate] of entries) {
        if (humanPlayerIds.has(playerId)) votes.push(rate);
    }
    return votes;
}

function averageRate(rates: number[]): number | null {
    if (rates.length === 0) return null;
    const sum = rates.reduce((a, b) => a + b, 0);
    return sum / rates.length;
}

export class TimeControlImpl implements TimeControl {
    baseRate: number;
    playerVotes: Map<PlayerId, number>;
    /** Upper bound for human votes and clamping (from `GameConfiguration.maxTimeRate`). */
    maxVoteRate: number;

    constructor(baseRate: number = 1, maxVoteRate: number = 10) {
        const safeMax = Number.isFinite(maxVoteRate) && maxVoteRate > 0 ? maxVoteRate : 10;
        const safeBase = Math.max(0, Math.min(safeMax, Number.isFinite(baseRate) ? baseRate : 1));
        this.baseRate = safeBase;
        this.maxVoteRate = safeMax;
        this.playerVotes = new Map();
    }

    calculateActualRate(humanPlayerIds?: Set<PlayerId>): number {
        if (!humanPlayerIds || humanPlayerIds.size === 0) return this.baseRate;
        const votes = getVotesFromHumanPlayers(this.playerVotes, humanPlayerIds);
        const rate = averageRate(votes);
        if (rate === null) return this.baseRate;
        return rate;
    }

    setPlayerVote(playerId: PlayerId, rate: number): void {
        const clampedRate = Math.max(0, Math.min(this.maxVoteRate, rate));
        this.playerVotes.set(playerId, clampedRate);
    }

    removePlayerVote(playerId: PlayerId): void {
        this.playerVotes.delete(playerId);
    }

    getDaysToProcess(elapsedSeconds: number, humanPlayerIds?: Set<PlayerId>): number {
        const actualRate = this.calculateActualRate(humanPlayerIds);
        return actualRate * elapsedSeconds;
    }
}
