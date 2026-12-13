import type { Player, SnakeState, PendingGameConfiguration } from '#lib/game/entities/gameTypes.js';
import type { SnakePlayMode } from '#lib/game/playMode.js';

export interface GameRecord {
    gameId: string;
    status: 'PENDING' | 'ACTIVE' | 'COMPLETED';
    players: Player[];
    gameState?: SnakeState;
    createdAt: number;
    lastUpdateAt: number;
    gameType: 'MULTIPLAYER' | 'AI';
    /** ACTIVE: `local` = browser sim (no SnakeRoom); `room` = Tick Room DO. */
    playMode?: SnakePlayMode;
    pendingConfiguration?: PendingGameConfiguration;
    /** Short party room code for PENDING lobbies. */
    roomCode?: string;
    /** Sibling rematch game id; set on the COMPLETED source. */
    rematchGameId?: string;
    /** Human seats that opened a rematch lobby. */
    rematchArrivedSlots?: number[];
}
