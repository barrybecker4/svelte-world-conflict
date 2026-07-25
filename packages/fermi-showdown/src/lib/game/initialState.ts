import type { Difficulty, GameRecord, Player } from './types';
import { createInitialFermiState } from './phases';

export function emptyPlayer(slotIndex: number, color: string): Player {
    return {
        slotIndex,
        name: '',
        color,
        isAI: false
    };
}

export function createNewGameRecord(
    gameId: string,
    hostName: string,
    maxPlayers: number,
    playerColors: string[],
    difficulty: Difficulty,
    totalRounds: number
): GameRecord {
    const now = Date.now();
    const players: Player[] = [];
    for (let i = 0; i < maxPlayers; i++) {
        const color = playerColors[i % playerColors.length] ?? playerColors[0]!;
        if (i === 0) {
            players.push({
                slotIndex: 0,
                name: hostName.trim(),
                color,
                isAI: false
            });
        } else {
            players.push(emptyPlayer(i, color));
        }
    }

    return {
        gameId,
        status: 'PENDING',
        hostSlotIndex: 0,
        maxPlayers,
        players,
        fermi: createInitialFermiState(difficulty, totalRounds, now),
        createdAt: now,
        lastUpdateAt: now,
        activity: []
    };
}
