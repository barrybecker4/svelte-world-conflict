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
        let votesToConsider: number[];

        if (humanPlayerIds && humanPlayerIds.size > 0) {
            // Only consider votes from human players
            const allEntries = Array.from(this.playerVotes.entries());
            votesToConsider = allEntries
                .filter(([playerId]) => humanPlayerIds.has(playerId))
                .map(([, rate]) => rate);
        } else {
            // Fallback: consider all votes (for backward compatibility)
            votesToConsider = Array.from(this.playerVotes.values());
        }

        if (votesToConsider.length === 0) return this.baseRate;
        return votesToConsider.reduce((a, b) => a + b, 0) / votesToConsider.length;
    }

    setPlayerVote(playerId: PlayerId, rate: number): void {
        // Clamp rate to 0-10
        const clampedRate = Math.max(0, Math.min(10, rate));
        this.playerVotes.set(playerId, clampedRate);
    }

    removePlayerVote(playerId: PlayerId): void {
        this.playerVotes.delete(playerId);
    }

    /**
     * Remove votes from AI players (cleanup for games created before AI votes were excluded)
     */
    removeAIPlayerVotes(humanPlayerIds: Set<PlayerId>): void {
        const aiPlayerIds = Array.from(this.playerVotes.keys()).filter(
            playerId => !humanPlayerIds.has(playerId)
        );
        for (const aiPlayerId of aiPlayerIds) {
            this.playerVotes.delete(aiPlayerId);
        }
    }

    // Get the number of game days to process based on elapsed real time
    getDaysToProcess(elapsedSeconds: number, humanPlayerIds?: Set<PlayerId>): number {
        const actualRate = this.calculateActualRate(humanPlayerIds);
        return actualRate * elapsedSeconds;
    }
}
