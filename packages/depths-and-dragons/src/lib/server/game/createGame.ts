import { json } from '@sveltejs/kit';
import { GameStorage } from '#lib/server/storage/GameStorage.js';
import { GameStatsService } from '#lib/server/storage/GameStatsService.js';
import { createNewGameRecord } from '@dnd/game-core/lifecycle/initialState';
import { generateGameId } from '#lib/server/api-utils.js';
import { WebSocketNotifications, wsNotifyEnv } from '#lib/server/websocket/WebSocketNotifier.js';
import { DEFAULT_MAX_PLAYERS, MAX_PLAYERS, PLAYER_COLORS } from '@dnd/game-core/player/limits';
import { tryStartFromLobby } from '@dnd/game-core/lifecycle/startFromLobby';
import { defaultScenarioId, getScenarioById } from '@dnd/game-core/scenario/scenarios';
import { setPlayerSetup } from '@dnd/game-core/player/playerSetups';
import { validatePlayerSetup } from '#lib/server/players/validatePlayerSetup.js';
import { assignSlotClaim } from '@dnd/game-core/player/slotClaims';
import type { GameDifficulty, NarrativeVerbosity, PlayerSetup } from '@dnd/game-core/types';
import type { GameRecord } from '#lib/roomTypes.js';
import { sceneImageSizeFromLargeFlag } from '@dnd/game-core/sceneImage/config';
import { DEFAULT_GAME_DIFFICULTY, parseGameDifficulty } from '@dnd/game-core/game/difficulty';
import { parseNarrativeVerbosity } from '@dnd/game-core/game/narrativeVerbosity';
import { parseConfigurableNarrativeModel } from '@dnd/game-core/display/chat/configureNarrativeModels';
import type { HostAuthResult } from '#lib/server/auth/hostAuth.js';
import { isNearLevelUpStartEnabled } from '#lib/server/devFlags.js';

function clamp(n: number, lo: number, hi: number): number {
    return Math.min(hi, Math.max(lo, n));
}

export type CreateGameBody = {
    playerName?: string;
    maxPlayers?: number;
    scenarioId?: string;
    playerSetup?: PlayerSetup;
    claimId?: string;
    consistentSceneImages?: boolean;
    largeSceneImages?: boolean;
    difficulty?: string;
    narrativeModel?: string;
    narrativeVerbosity?: string;
};

export type ParsedCreateGameBody =
    | { ok: false; error: string; status: number }
    | {
          ok: true;
          playerSetup: PlayerSetup;
          maxPlayers: number;
          scenarioId: string;
          difficulty: GameDifficulty;
          narrativeModel: ReturnType<typeof parseConfigurableNarrativeModel>;
          narrativeVerbosity: NarrativeVerbosity | undefined;
          consistentSceneImages: boolean;
          largeSceneImages: boolean;
          claimId: string;
      };

export function parseCreateGameBody(body: CreateGameBody): ParsedCreateGameBody {
    const playerName = (body.playerName ?? '').trim();
    if (!playerName) return { ok: false, error: 'Player name is required', status: 400 };

    const setupValidation = validatePlayerSetup(body.playerSetup);
    if (!setupValidation.valid || !setupValidation.setup) {
        return { ok: false, error: setupValidation.error ?? 'Invalid character setup', status: 400 };
    }

    const maxPlayers = clamp(
        typeof body.maxPlayers === 'number' ? body.maxPlayers : DEFAULT_MAX_PLAYERS,
        1,
        MAX_PLAYERS
    );
    const scenarioId = body.scenarioId?.trim() || defaultScenarioId;
    if (!getScenarioById(scenarioId)) {
        return { ok: false, error: `Unknown scenario: ${scenarioId}`, status: 400 };
    }

    const difficulty = parseGameDifficulty(body.difficulty) ?? DEFAULT_GAME_DIFFICULTY;
    const rawNarrativeModel = body.narrativeModel;
    const hasNarrativeModel = typeof rawNarrativeModel === 'string' && rawNarrativeModel.trim().length > 0;
    const narrativeModel = hasNarrativeModel ? parseConfigurableNarrativeModel(rawNarrativeModel) : undefined;
    if (hasNarrativeModel && !narrativeModel) {
        return { ok: false, error: 'Invalid narrative model', status: 400 };
    }

    const narrativeVerbosity = parseNarrativeVerbosity(body.narrativeVerbosity) ?? undefined;
    const claimId = (body.claimId ?? '').trim() || crypto.randomUUID();
    return {
        ok: true,
        playerSetup: setupValidation.setup,
        maxPlayers,
        scenarioId,
        difficulty,
        narrativeModel,
        narrativeVerbosity,
        consistentSceneImages: body.consistentSceneImages === true,
        largeSceneImages: body.largeSceneImages === true,
        claimId
    };
}

export async function buildNewGameRecord(
    parsed: Extract<ParsedCreateGameBody, { ok: true }>,
    hostAuth: Extract<HostAuthResult, { ok: true }>,
    platform: App.Platform
): Promise<{ game: GameRecord; gameId: string; claimId: string }> {
    const gameId = generateGameId();
    const nearLevelUpStart = await isNearLevelUpStartEnabled(platform);
    const game = createNewGameRecord(
        gameId,
        parsed.playerSetup.characterName,
        parsed.maxPlayers,
        PLAYER_COLORS,
        parsed.scenarioId,
        {
            consistentSceneImages: parsed.consistentSceneImages,
            sceneImageSize: sceneImageSizeFromLargeFlag(parsed.largeSceneImages),
            difficulty: parsed.difficulty,
            narrativeModel: parsed.narrativeModel,
            narrativeVerbosity: parsed.narrativeVerbosity,
            nearLevelUpStart
        }
    );
    game.hostUserId = hostAuth.user.id;
    game.hostEntitled = hostAuth.isEntitled;
    setPlayerSetup(game, 0, parsed.playerSetup);
    assignSlotClaim(game, 0, parsed.claimId);
    if (parsed.maxPlayers === 1) {
        tryStartFromLobby(game, Date.now());
    }
    return { game, gameId, claimId: parsed.claimId };
}

export async function persistAndNotifyNewGame(
    platform: App.Platform,
    game: GameRecord,
    gameId: string,
    claimId: string
): Promise<Response> {
    const storage = GameStorage.create(platform);
    await GameStatsService.create(platform).recordGameStarted(game);
    await storage.saveGame(game);

    const notifyEnv = wsNotifyEnv(platform);
    try {
        if (game.status === 'PENDING') await WebSocketNotifications.lobbyGameCreated(game, notifyEnv);
        else await WebSocketNotifications.lobbyGameRemoved(gameId, notifyEnv);
    } catch (err) {
        console.error('lobbyGameCreated notify failed', { gameId: game.gameId, err });
    }
    if (game.status === 'ACTIVE') {
        await WebSocketNotifications.gameStarted(game, notifyEnv);
        await WebSocketNotifications.gameUpdate(game, notifyEnv);
    }

    return json({
        gameId,
        roomCode: game.roomCode,
        playerSlotIndex: 0,
        claimId,
        player: game.players[0],
        game,
        message: 'Game created'
    });
}
