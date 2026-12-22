import { json } from '@sveltejs/kit';
import { GameStorage } from '#lib/server/GameStorage.js';
import { WebSocketNotifications } from '#lib/server/WebSocketNotifier.js';
import { redactGameForApi } from '#lib/game/redact.js';
import { EthicsRuleError, reduce } from '#lib/core/reducer.js';
import { getDilemmaById } from '#lib/core/dilemmaBank.js';
import type { EthicsAction, GameRecord } from '#lib/game/types.js';
import { handleApiError } from '#lib/server/api-utils.js';
import { requirePlatform } from 'multiplayer-framework/server';

export async function runEthicsCheckMutation(
    platform: App.Platform | undefined,
    gameId: string,
    actorSlot: number,
    buildAction: (game: GameRecord) => EthicsAction
) {
    try {
        const plat = requirePlatform(platform);
        const storage = GameStorage.create(plat);
        const game = await storage.loadGame(gameId);
        if (!game) return json({ error: 'Game not found' }, { status: 404 });
        if (game.status !== 'ACTIVE') return json({ error: 'Game is not active' }, { status: 400 });

        const action = buildAction(game);
        if (action.type === 'ASK' && !action.promptText) {
            const d = getDilemmaById(action.dilemmaId);
            action.promptText = d?.prompt ?? action.dilemmaId;
        }

        const now = Date.now();
        const prev = game.lastUpdateAt;
        reduce(game, action, now);
        game.lastUpdateAt = Date.now();
        await storage.saveGame(game, prev);
        await WebSocketNotifications.gameUpdate(game);

        return json({
            success: true,
            game: redactGameForApi(game, actorSlot)
        });
    } catch (error) {
        if (error instanceof EthicsRuleError) {
            return json({ error: error.message }, { status: 400 });
        }
        return handleApiError(error, 'updating game');
    }
}
