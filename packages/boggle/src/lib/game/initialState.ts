import type { GameRecord, Player } from './types';
import { createInitialBoggleState } from './phases';

export function emptyPlayer(slotIndex: number, color: string): Player {
    return {
        slotIndex,
        name: '',
        color,
        isAI: false
    };
}

import type { BoardSize } from './constants';

export function createNewGameRecord(
    gameId: string,
    hostName: string,
    maxPlayers: number,
    playerColors: string[],
    roundDurationMs: number,
    boardSize: BoardSize = 4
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
        boggle: createInitialBoggleState(roundDurationMs, boardSize),
        createdAt: now,
        lastUpdateAt: now,
        activity: []
    };
}
