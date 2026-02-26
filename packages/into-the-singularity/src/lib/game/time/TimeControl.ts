// Time control system for game speed management

import type { PlayerId, TimeControl } from '$lib/game/types';

export class TimeControlImpl implements TimeControl {
    baseRate: number;
    playerVotes: Map<PlayerId, number>;

    constructor(baseRate: number = 1) {
        this.baseRate = baseRate;
        this.playerVotes = new Map();
    }

    calculateActualRate(humanPlayerIds?: Set<PlayerId>): number {
        if (!humanPlayerIds || humanPlayerIds.size === 0) {
            return this.baseRate;
        }
        const allEntries = Array.from(this.playerVotes.entries());
        const votesToConsider = allEntries
            .filter(([playerId]) => humanPlayerIds.has(playerId))
            .map(([, rate]) => rate);
        if (votesToConsider.length === 0) return this.baseRate;
        const sum = votesToConsider.reduce((a, b) => a + b, 0);
        return sum / votesToConsider.length;
    }

    setPlayerVote(playerId: PlayerId, rate: number): void {
        // Clamp rate to 0-10
        const clampedRate = Math.max(0, Math.min(10, rate));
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
