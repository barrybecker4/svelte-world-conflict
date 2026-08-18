import type { Player, AiDifficulty, SplashState } from '$lib/game/entities/gameTypes';
import { getPlayerDefaultName } from '$lib/game/constants/playerConfigs';
import { logger } from 'multiplayer-framework/shared';
import { GameStorage } from '$lib/server/storage/GameStorage';
import type { GameRecord } from '$lib/server/storage/types';
import { createInitialState } from '$lib/game/state/SplashStateFactory';
import { resolvePlayMode } from '$lib/game/playMode';
import { createPlayer } from './createPlayer';

export function buildPlayersForStart(gameRecord: GameRecord): Player[] {
    const players = [...gameRecord.players];
    const slots = gameRecord.pendingConfiguration?.playerSlots ?? [];

    for (const slot of slots) {
        if (slot.type !== 'AI' && slot.type !== 'Open') continue;
        if (players.some(player => player.slotIndex === slot.slotIndex)) continue;

        const difficulty: AiDifficulty =
            slot.type === 'Open' ? 'medium' : (slot.difficulty ?? 'medium');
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

export async function startGame(gameId: string, gameStorage: GameStorage): Promise<StartGameResult> {
    const gameRecord = await gameStorage.loadPendingGame(gameId);

    if (!gameRecord || gameRecord.status !== 'PENDING' || !gameRecord.pendingConfiguration) {
        return { success: false };
    }

    const { settings } = gameRecord.pendingConfiguration;
    const players = buildPlayersForStart(gameRecord);
    const gameState = createInitialState(gameId, players, settings);

    gameRecord.status = 'ACTIVE';
    gameRecord.gameState = gameState;
    gameRecord.players = gameState.players;
    gameRecord.playMode = resolvePlayMode(gameState.players);
    delete gameRecord.pendingConfiguration;

    await gameStorage.saveGame(gameRecord);

    logger.info(`Game ${gameId} started with ${gameRecord.players.length} players`);

    return { success: true, gameState: gameRecord.gameState, game: gameRecord };
}
