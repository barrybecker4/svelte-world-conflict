import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/GameStorage';
import { GameStatsService } from '$lib/server/storage/GameStatsService';
import { createNewGameRecord } from '$lib/game/lifecycle/initialState';
import { handleApiError, generateGameId } from '$lib/server/api-utils';
import { WebSocketNotifications, wsNotifyEnv } from '$lib/server/WebSocketNotifier';
import { DEFAULT_MAX_PLAYERS, MAX_PLAYERS, PLAYER_COLORS } from '$lib/game/constants';
import { tryStartFromLobby } from '$lib/game/lifecycle/startFromLobby';
import { defaultScenarioId, getScenarioById } from '$lib/game/scenario/scenarioBank';
import { setPlayerSetup } from '$lib/game/player/playerSetups';
import { validatePlayerSetup } from '$lib/server/validatePlayerSetup';
import { assignSlotClaim } from '$lib/game/player/slotClaims';
import type { PlayerSetup } from '$lib/game/types';
import { sceneImageSizeFromLargeFlag } from '$lib/game/sceneImageConfig';
import { DEFAULT_GAME_DIFFICULTY, parseGameDifficulty } from '$lib/game/difficulty';
import { parseConfigurableNarrativeModel } from '$lib/game/configureNarrativeModels';
import { requireVerifiedHost } from '$lib/server/hostAuth';

function clamp(n: number, lo: number, hi: number): number {
    return Math.min(hi, Math.max(lo, n));
}

export const POST: RequestHandler = async ({ request, platform }) => {
    try {
        const hostAuth = await requireVerifiedHost(request, platform);
        if (!hostAuth.ok) {
            return json({ error: hostAuth.error }, { status: hostAuth.status });
        }

        const body = (await request.json()) as {
            playerName?: string;
            maxPlayers?: number;
            scenarioId?: string;
            playerSetup?: PlayerSetup;
            claimId?: string;
            consistentSceneImages?: boolean;
            largeSceneImages?: boolean;
            difficulty?: string;
            narrativeModel?: string;
        };
        const playerName = (body.playerName ?? '').trim();
        if (!playerName) return json({ error: 'Player name is required' }, { status: 400 });

        const setupValidation = validatePlayerSetup(body.playerSetup);
        if (!setupValidation.valid || !setupValidation.setup) {
            return json({ error: setupValidation.error ?? 'Invalid character setup' }, { status: 400 });
        }
        const playerSetup = setupValidation.setup;

        const maxPlayers = clamp(
            typeof body.maxPlayers === 'number' ? body.maxPlayers : DEFAULT_MAX_PLAYERS,
            1,
            MAX_PLAYERS
        );
        const scenarioId = body.scenarioId?.trim() || defaultScenarioId;
        if (!getScenarioById(scenarioId)) {
            return json({ error: `Unknown scenario: ${scenarioId}` }, { status: 400 });
        }

        const difficulty =
            parseGameDifficulty(body.difficulty) ?? DEFAULT_GAME_DIFFICULTY;

        const rawNarrativeModel = body.narrativeModel;
        const hasNarrativeModel =
            typeof rawNarrativeModel === 'string' && rawNarrativeModel.trim().length > 0;
        const narrativeModel = hasNarrativeModel
            ? parseConfigurableNarrativeModel(rawNarrativeModel)
            : undefined;
        if (hasNarrativeModel && !narrativeModel) {
            return json({ error: 'Invalid narrative model' }, { status: 400 });
        }

        const gameId = generateGameId();
        const game = createNewGameRecord(
            gameId,
            playerSetup.characterName,
            maxPlayers,
            PLAYER_COLORS,
            scenarioId,
            {
                consistentSceneImages: body.consistentSceneImages === true,
                sceneImageSize: sceneImageSizeFromLargeFlag(body.largeSceneImages === true),
                difficulty,
                narrativeModel
            }
        );
        game.hostUserId = hostAuth.user.id;
        game.hostEntitled = hostAuth.isEntitled;
        setPlayerSetup(game, 0, playerSetup);
        const claimId = (body.claimId ?? '').trim() || crypto.randomUUID();
        assignSlotClaim(game, 0, claimId);
        const now = Date.now();
        if (maxPlayers === 1) {
            tryStartFromLobby(game, now);
        }

        const storage = GameStorage.create(platform!);
        await GameStatsService.create(platform!).recordGameStarted(game);
        await storage.saveGame(game);

        const notifyEnv = wsNotifyEnv(platform);
        WebSocketNotifications.lobbyGameCreated(notifyEnv).catch(() => {});
        if (game.status === 'ACTIVE') {
            await WebSocketNotifications.gameStarted(game, notifyEnv);
            await WebSocketNotifications.gameUpdate(game, notifyEnv);
        }

        return json({
            gameId,
            playerSlotIndex: 0,
            claimId,
            player: game.players[0],
            game,
            message: 'Game created'
        });
    } catch (error) {
        return handleApiError(error, 'creating game');
    }
};
