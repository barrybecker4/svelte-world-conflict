import type { Player, SpaceWarState, PendingGameConfiguration } from '$lib/game/entities/gameTypes';
import type { SpaceWarPlayMode } from '$lib/game/playMode';

export interface GameRecord {
    gameId: string;
    status: 'PENDING' | 'ACTIVE' | 'COMPLETED';
    players: Player[];
    gameState?: SpaceWarState;
    createdAt: number;
    lastUpdateAt: number;
    gameType: 'MULTIPLAYER' | 'AI';
    /** Set on ACTIVE: local = browser sim (≤1 human); room = Tick Room DO. */
    playMode?: SpaceWarPlayMode;
    pendingConfiguration?: PendingGameConfiguration;
}
