import type { Player, TankBattleState, PendingGameConfiguration } from '$lib/game/entities/gameTypes';
import type { TankBattlePlayMode } from '$lib/game/playMode';

export interface GameRecord {
    gameId: string;
    status: 'PENDING' | 'ACTIVE' | 'COMPLETED';
    players: Player[];
    gameState?: TankBattleState;
    createdAt: number;
    lastUpdateAt: number;
    gameType: 'MULTIPLAYER' | 'AI';
    /** Set on ACTIVE: local = browser sim (≤1 human); room = Tick Room DO. */
    playMode?: TankBattlePlayMode;
    pendingConfiguration?: PendingGameConfiguration;
    /** Sibling rematch game id; set on the COMPLETED source. */
    rematchGameId?: string;
    /** Human seats that opened a rematch lobby. */
    rematchArrivedSlots?: number[];
}
