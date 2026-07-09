import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { GameState } from '$lib/game/state/GameState';
import { Region } from '$lib/game/entities/Region';
import { handleApiError } from '$lib/server/api-utils';
import { GAME_CONSTANTS } from '$lib/game/constants/gameConstants';
import { WebSocketNotifications } from '$lib/server/websocket/WebSocketNotifier';
import { AI_PERSONALITIES } from '$lib/game/entities/aiPersonalities';
import { getPlayerConfig } from '$lib/game/constants/playerConfigs';
import { validateAiDifficulty, defaultGameSettings } from '$lib/game/utils/gameConfigurationUtils';
import { getAiLevelFromDifficulty } from '$lib/server/ai/AiHeuristics';
import { logger } from 'multiplayer-framework/shared';
import { requirePlatform } from 'multiplayer-framework/server';

/**
 * Start a pending multiplayer game
 * Forces the game to start even with open slots by filling them with AI players
 */
export const POST: RequestHandler = async ({ params, platform }) => {
    try {
        const { gameId } = params;

        const gameStorage = GameStorage.create(requirePlatform(platform));

        const game = await gameStorage.getGame(gameId);
        if (!game) {
            return json({ error: 'Game not found' }, { status: 404 });
        }

        if (game.status !== 'PENDING') {
            return json({ error: 'Game is not in pending state' }, { status: 400 });
        }

        // Get AI difficulty before filling slots (Nice, Rude, Mean, Evil); invalid/legacy values fall back to default
        const rawDifficulty =
            game.pendingConfiguration?.settings?.aiDifficulty ?? game.worldConflictState?.aiDifficulty ?? '';
        const aiDifficulty = validateAiDifficulty(rawDifficulty, defaultGameSettings.aiDifficulty);

        const updatedPlayers = fillRemainingSlotsWithAI(game, aiDifficulty);

        logger.info(
            `Starting game with ${updatedPlayers.length} players (${updatedPlayers.filter(p => !p.isAI).length} human)`
        );
        const regions = reconstructRegions(game.worldConflictState?.regions);

        // Get time limit from pending configuration or use default
        const moveTimeLimit =
            game.pendingConfiguration?.settings?.timeLimit ||
            game.worldConflictState?.moveTimeLimit ||
            GAME_CONSTANTS.STANDARD_HUMAN_TIME_LIMIT;

        // Initialize World Conflict game state with properly constructed regions
        const gameState = GameState.createInitialState(
            gameId,
            updatedPlayers,
            regions,
            game.worldConflictState?.maxTurns,
            moveTimeLimit,
            aiDifficulty
        );

        const gameStateJSON = gameState.toJSON();

        const updatedGame = {
            ...game,
            players: updatedPlayers,
            status: 'ACTIVE' as const,
            worldConflictState: gameStateJSON,
            lastMoveAt: Date.now()
        };

        await gameStorage.saveGame(updatedGame);

        // Notify clients that the game has started
        await WebSocketNotifications.gameStarted(gameId, updatedGame);
        await WebSocketNotifications.gameSnapshot(
            gameId,
            updatedGame.worldConflictState,
            updatedGame.worldConflictState.actionSeq ?? 0
        );
        await WebSocketNotifications.lobbyGameRemoved(gameId);

        // AI turns will be triggered by the client after it loads the initial state and connects to WebSocket
        // This ensures clients can see and animate the AI's moves properly

        return json({
            success: true,
            gameId: updatedGame.gameId,
            gameStatus: updatedGame.status,
            worldConflictState: updatedGame.worldConflictState,
            players: updatedGame.players
        });
    } catch (error) {
        return handleApiError(error, `starting game ${params.gameId}`);
    }
};

function getPersonalitiesForLevel(aiDifficulty: string): typeof AI_PERSONALITIES {
    const targetLevel = getAiLevelFromDifficulty(aiDifficulty);
    const matching = AI_PERSONALITIES.filter(p => p.level === targetLevel);
    return matching.length > 0 ? matching : [...AI_PERSONALITIES];
}

function fillRemainingSlotsWithAI(game: any, aiDifficulty: string): any[] {
    const players = [...game.players];
    const availablePersonalities = getPersonalitiesForLevel(aiDifficulty);

    if (game.pendingConfiguration?.playerSlots) {
        const playerSlots = game.pendingConfiguration.playerSlots;
        const activeSlots = playerSlots.filter((slot: any) => slot && slot.type !== 'Off');

        for (const slot of activeSlots) {
            // Use slotIndex property (not index) as saved by GameConfiguration
            const slotIndex = slot.slotIndex;

            if (slot.type === 'Open' && !players.find(p => p.slotIndex === slotIndex)) {
                // Pick personality from those matching the difficulty level
                const personality = availablePersonalities[slotIndex % availablePersonalities.length];

                // Get default name from player config (not stored in slot)
                const playerConfig = getPlayerConfigForSlot(slotIndex);
                const aiName = playerConfig.defaultName;

                players.push({
                    id: `ai_${slotIndex}`,
                    slotIndex: slotIndex,
                    name: aiName,
                    color: getPlayerConfig(slotIndex).colorStart,
                    isAI: true,
                    personality: personality.name
                });
            }
        }
    } else {
        // Fill up to max players
        while (players.length < GAME_CONSTANTS.MAX_PLAYERS) {
            const aiIndex = players.length;
            const personality = availablePersonalities[aiIndex % availablePersonalities.length];

            players.push({
                id: `ai_${aiIndex}`,
                slotIndex: aiIndex,
                name: `AI Player ${aiIndex + 1}`,
                color: getPlayerConfig(aiIndex).colorStart,
                isAI: true,
                personality: personality.name
            });
        }
    }

    return players;
}

function reconstructRegions(regionData: any): Region[] {
    if (!regionData?.length) {
        return [];
    }
    return regionData.map((data: any) => new Region(data));
}

function getPlayerConfigForSlot(slotIndex: number) {
    return getPlayerConfig(slotIndex);
}
