import type { Player, AiDifficulty, SplashState } from '#lib/game/entities/gameTypes.js';
import { getPlayerDefaultName } from '#lib/game/constants/playerConfigs.js';
import { logger } from 'multiplayer-framework/shared';
import { GameStorage } from '#lib/server/storage/GameStorage.js';
import type { GameRecord } from '#lib/server/storage/types.js';
import { createInitialState } from '#lib/game/state/SplashStateFactory.js';
import { resolvePlayMode } from '#lib/game/playMode.js';
import { createPlayer } from './createPlayer';

export function buildPlayersForStart(gameRecord: GameRecord): Player[] {
    const players = [...gameRecord.players];
    const slots = gameRecord.pendingConfiguration?.playerSlots ?? [];

    for (const slot of slots) {
        if (slot.type !== 'AI' && slot.type !== 'Open') continue;
        if (players.some(player => player.slotIndex === slot.slotIndex)) continue;

        const difficulty: AiDifficulty =
            slot.type === 'Open' ? 'medium' : (slot.difficulty ?? 'easy');
        players.push(
            createPlayer(
                slot.name || getPlayerDefaultName(slot.slotIndex),
                slot.slotIndex,
                true,
                difficulty
            )
        );
    }

    return players.sort((a, b) => a.slotIndex - b.slotIndex);
}

export type StartGameResult = {
    success: boolean;
    gameState?: SplashState;
    game?: GameRecord;
};

export async function startGame(game: string | GameRecord, gameStorage: GameStorage): Promise<StartGameResult> {
    const gameRecord = typeof game === 'string' ? await gameStorage.loadPendingGame(game) : game;

    if (!gameRecord || gameRecord.status !== 'PENDING' || !gameRecord.pendingConfiguration) {
        return { success: false };
    }

    const { gameId, lastUpdateAt } = gameRecord;
    const { settings } = gameRecord.pendingConfiguration;
    const players = buildPlayersForStart(gameRecord);
    const gameState = createInitialState(gameId, players, settings);

    gameRecord.status = 'ACTIVE';
    gameRecord.gameState = gameState;
    gameRecord.players = gameState.players;
    gameRecord.playMode = resolvePlayMode(gameState.players);
    delete gameRecord.pendingConfiguration;
    delete gameRecord.rematchArrivedSlots;

    await gameStorage.saveGame(gameRecord, lastUpdateAt);

    logger.info(`Game ${gameId} started with ${gameRecord.players.length} players`);

    return { success: true, gameState: gameRecord.gameState, game: gameRecord };
}
