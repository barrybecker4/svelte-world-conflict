// Time control system for game speed management

import type { PlayerId, TimeControl } from './types';

export class TimeControlImpl implements TimeControl {
    baseRate: number;
    playerVotes: Map<PlayerId, number>;

    constructor(baseRate: number = 1) {
        this.baseRate = baseRate;
        this.playerVotes = new Map();
    }

    calculateActualRate(): number {
        const humanVotes = Array.from(this.playerVotes.values());
        if (humanVotes.length === 0) return this.baseRate;
        return humanVotes.reduce((a, b) => a + b, 0) / humanVotes.length;
    }

    setPlayerVote(playerId: PlayerId, rate: number): void {
        // Clamp rate to 0-10
        const clampedRate = Math.max(0, Math.min(10, rate));
        this.playerVotes.set(playerId, clampedRate);
    }

    removePlayerVote(playerId: PlayerId): void {
        this.playerVotes.delete(playerId);
    }

    // Get the number of game days to process based on elapsed real time
    getDaysToProcess(elapsedSeconds: number): number {
        const actualRate = this.calculateActualRate();
        return actualRate * elapsedSeconds;
    }
}

