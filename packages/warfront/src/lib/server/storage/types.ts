import type { Player, WarfrontState, PendingGameConfiguration } from '#lib/game/entities/gameTypes.js';
import type { WarfrontPlayMode } from '#lib/game/playMode.js';

export interface GameRecord {
    gameId: string;
    roomCode?: string;
    status: 'PENDING' | 'ACTIVE' | 'COMPLETED';
    players: Player[];
    gameState?: WarfrontState;
    createdAt: number;
    lastUpdateAt: number;
    gameType: 'MULTIPLAYER' | 'AI';
    /** Set on ACTIVE: local = browser sim (≤1 human); room = Tick Room DO. */
    playMode?: WarfrontPlayMode;
    pendingConfiguration?: PendingGameConfiguration;
    /** Sibling rematch game id; set on the COMPLETED source. */
    rematchGameId?: string;
    /** Human seats that opened a rematch lobby. */
    rematchArrivedSlots?: number[];
}
