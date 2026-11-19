import type { GameRecord, GameState, GameStateData } from '#lib/game/types.js';
import { getHumanPlayerIds } from '#lib/server/humanPlayerIds.js';
import { serializeGameState } from '#lib/game/state/gameStateSerializer.js';

export interface StoredGameRecord extends Omit<GameRecord, 'gameState' | 'playerSetups'> {
    gameState?: GameState | GameStateData | null;
    playerSetups?: Record<number, unknown> | Map<number, unknown>;
}

export function toStoredGameRecord(game: GameRecord): StoredGameRecord {
    return {
        ...game,
        lastUpdateAt: game.lastUpdateAt || Date.now(),
        gameState: game.gameState ? serializeGameState(game.gameState, getHumanPlayerIds(game)) : null,
        playerSetups: game.playerSetups ? Object.fromEntries(game.playerSetups) : undefined
    };
}
