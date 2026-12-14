import type { Player, WebHockeyState, PendingGameConfiguration } from '#lib/game/entities/gameTypes.js';
import type { WebHockeyPlayMode } from '#lib/game/playMode.js';

export interface GameRecord {
    gameId: string;
    status: 'PENDING' | 'ACTIVE' | 'COMPLETED';
    players: Player[];
    gameState?: WebHockeyState;
    createdAt: number;
    lastUpdateAt: number;
    gameType: 'MULTIPLAYER' | 'AI';
    /** Set on ACTIVE: local = browser sim (≤1 human); room = Tick Room DO. */
    playMode?: WebHockeyPlayMode;
    pendingConfiguration?: PendingGameConfiguration;
    /** Short party room code for PENDING lobbies. */
    roomCode?: string;
    /** Sibling rematch game id; set on the COMPLETED source. */
    rematchGameId?: string;
    /** Human seats that opened a rematch lobby. */
    rematchArrivedSlots?: number[];
}
