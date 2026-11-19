import { json } from '@sveltejs/kit';
import type { RequestHandler } from '@sveltejs/kit';
import { GameStorage } from '#lib/server/storage/GameStorage.js';
import { handleApiError, requirePlatform } from '#lib/server/api-utils.js';
import { wsNotifyEnv } from '#lib/server/websocket/WebSocketNotifier.js';
import type { ChatMessage, GameRecord } from '@dnd/game-core/types';
import { executePartyAction } from './partyRouteHandler';

export type PartyRouteConfig<TBody> = {
    errorContext: string;
    validateBody: (body: TBody) => { ok: true; playerSlot: number; claimId?: string } | { ok: false; error: string };
    apply: (game: GameRecord, body: TBody) => ChatMessage;
};

export function createPartyPostRoute<TBody extends { playerSlot?: number; claimId?: string }>(
    config: PartyRouteConfig<TBody>
): RequestHandler {
    return async ({ params, request, platform }) => {
        try {
            const gameId = params.gameId;
            if (!gameId) {
                return json({ error: 'Game ID is required' }, { status: 400 });
            }
            const validPlatform = requirePlatform(platform);
            const body = (await request.json()) as TBody;
            const validated = config.validateBody(body);
            if (!validated.ok) {
                return json({ error: validated.error }, { status: 400 });
            }

            const storage = GameStorage.create(validPlatform);
            const game = await storage.getGame(gameId);
            if (!game) return json({ error: 'Game not found' }, { status: 404 });
            if (game.status !== 'ACTIVE') return json({ error: 'Game is not active' }, { status: 400 });

            const result = await executePartyAction(
                storage,
                game,
                { playerSlot: validated.playerSlot, claimId: validated.claimId },
                g => config.apply(g, body),
                wsNotifyEnv(validPlatform)
            );
            if (!result.ok) {
                return json({ error: result.error }, { status: result.status });
            }

            return json({ game: result.game, systemMessage: result.systemMessage });
        } catch (error) {
            return handleApiError(error, config.errorContext);
        }
    };
}
