import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/GameStorage';
import { GameStatsService } from '$lib/server/storage/GameStatsService';
import { handleApiError } from '$lib/server/api-utils';
import { WebSocketNotifications, wsNotifyEnv } from '$lib/server/WebSocketNotifier';
import { validatePlayerNameNotDuplicate } from 'multiplayer-framework/shared';
import { tryStartFromLobby } from '$lib/game/lifecycle/startFromLobby';
import { setPlayerSetup } from '$lib/game/player/playerSetups';
import { validatePlayerSetup } from '$lib/server/validatePlayerSetup';
import { assignSlotClaim } from '$lib/game/player/slotClaims';
import type { PlayerSetup } from '$lib/game/types';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const body = (await request.json()) as {
            playerName?: string;
            playerSetup?: PlayerSetup;
            slotIndex?: number;
            claimId?: string;
        };
        const playerName = (body.playerName ?? '').trim();
        if (!playerName) return json({ error: 'Player name is required' }, { status: 400 });

        const setupValidation = validatePlayerSetup(body.playerSetup);
        if (!setupValidation.valid || !setupValidation.setup) {
            return json({ error: setupValidation.error ?? 'Invalid character setup' }, { status: 400 });
        }
        const playerSetup = setupValidation.setup;

        const storage = GameStorage.create(platform!);
        const game = await storage.getGame(params.gameId);
        if (!game) return json({ error: 'Game not found' }, { status: 404 });
        if (game.status !== 'PENDING') return json({ error: 'Game already started' }, { status: 400 });

        const dup = validatePlayerNameNotDuplicate(playerSetup.characterName, game.players);
        if (!dup.valid) return json({ error: dup.error ?? 'Invalid name' }, { status: 400 });

        let slot = body.slotIndex;
        if (slot === undefined || slot === null) {
            slot = game.players.findIndex((p) => !p.name.trim());
        }
        if (slot < 0 || slot >= game.players.length) {
            return json({ error: 'Game is full' }, { status: 400 });
        }
        if (game.players[slot]!.name.trim()) {
            return json({ error: 'That seat is already taken' }, { status: 400 });
        }

        game.players[slot] = { ...game.players[slot]!, name: playerSetup.characterName };
        setPlayerSetup(game, slot, playerSetup);
        const claimId = (body.claimId ?? '').trim() || crypto.randomUUID();
        assignSlotClaim(game, slot, claimId);
        const started = tryStartFromLobby(game, Date.now());
        await GameStatsService.create(platform!).recordLobbyUpdate(game);
        await storage.saveGame(game);

        const notifyEnv = wsNotifyEnv(platform);
        if (started) {
            await WebSocketNotifications.gameStarted(game, notifyEnv);
        }
        await WebSocketNotifications.gameUpdate(game, notifyEnv);

        return json({
            playerSlotIndex: slot,
            claimId,
            player: game.players[slot],
            game,
            started
        });
    } catch (error) {
        return handleApiError(error, 'joining game');
    }
};
