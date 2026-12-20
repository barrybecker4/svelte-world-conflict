import type { Player, SplashState, PendingGameConfiguration } from '#lib/game/entities/gameTypes.js';
import type { SplashPlayMode } from '#lib/game/playMode.js';

export interface GameRecord {
    gameId: string;
    roomCode?: string;
    status: 'PENDING' | 'ACTIVE' | 'COMPLETED';
    players: Player[];
    gameState?: SplashState;
    createdAt: number;
    lastUpdateAt: number;
    gameType: 'MULTIPLAYER' | 'AI';
    /** Set on ACTIVE: local = browser sim (≤1 human); room = Tick Room DO. */
    playMode?: SplashPlayMode;
    pendingConfiguration?: PendingGameConfiguration;
    /** Sibling rematch game id; set on the COMPLETED source. */
    rematchGameId?: string;
    /** Human seats that opened a rematch lobby. */
    rematchArrivedSlots?: number[];
}
