import type { Player, TankBattleState, PendingGameConfiguration } from '$lib/game/entities/gameTypes';

export interface GameRecord {
    gameId: string;
    status: 'PENDING' | 'ACTIVE' | 'COMPLETED';
    players: Player[];
    gameState?: TankBattleState;
    createdAt: number;
    lastUpdateAt: number;
    gameType: 'MULTIPLAYER' | 'AI';
    pendingConfiguration?: PendingGameConfiguration;
}
