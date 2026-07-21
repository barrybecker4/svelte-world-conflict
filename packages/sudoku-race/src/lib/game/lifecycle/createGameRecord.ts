import type { GameRecord, Player, SudokuSettings } from '../types';
import { createInitialSudokuState } from './phases';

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
    settings: Partial<SudokuSettings>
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
        sudoku: createInitialSudokuState(settings),
        createdAt: now,
        lastUpdateAt: now,
        activity: []
    };
}
