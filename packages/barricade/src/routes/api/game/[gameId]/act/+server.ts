import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '#lib/server/GameStorage.js';
import { WebSocketNotifications } from '#lib/server/WebSocketNotifier.js';
import { handleApiError } from '#lib/server/api-utils.js';
import { applyBarricadeAction } from '#lib/server/actMutation.js';
import { requirePlatform } from 'multiplayer-framework/server';
import { mutateGameRecordWithRetry } from 'multiplayer-framework/shared';
import type { Cell, GameRecord, Wall } from '#lib/game/types.js';

function isCell(value: unknown): value is Cell {
    if (!value || typeof value !== 'object') return false;
    const cell = value as Cell;
    return (
        Number.isInteger(cell.r) && Number.isInteger(cell.c) && cell.r >= 0 && cell.r < 14 && cell.c >= 0 && cell.c < 11
    );
}

function isWall(value: unknown): value is Wall {
    if (!value || typeof value !== 'object') return false;
    const wall = value as Wall;
    return (
        (wall.orientation === 'vertical' || wall.orientation === 'horizontal') &&
        Number.isInteger(wall.r) &&
        Number.isInteger(wall.c)
    );
}

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as {
            type?: string;
            from?: unknown;
            to?: unknown;
            wall?: unknown;
            playerSlotIndex?: number;
        };
        if (body.type === 'pawn' && (!isCell(body.from) || !isCell(body.to))) {
            return json({ error: 'Invalid pawn move' }, { status: 400 });
        }
        if (body.type === 'wall' && !isWall(body.wall)) {
            return json({ error: 'Invalid wall' }, { status: 400 });
        }

        const storage = GameStorage.create(requirePlatform(platform));
        const outcome = await mutateGameRecordWithRetry<GameRecord>({
            storage,
            gameId: gameId!,
            apply: (game, now) =>
                applyBarricadeAction(
                    game,
                    {
                        type: body.type,
                        from: isCell(body.from) ? body.from : undefined,
                        to: isCell(body.to) ? body.to : undefined,
                        wall: isWall(body.wall) ? body.wall : undefined,
                        playerSlotIndex: body.playerSlotIndex
                    },
                    now
                )
        });

        if (outcome.kind === 'error') return json({ error: outcome.error }, { status: outcome.status });
        if (outcome.kind === 'rejected') return json({ error: outcome.reason }, { status: 400 });

        await WebSocketNotifications.gameUpdate(outcome.game);
        return json({
            success: true,
            gameState: outcome.game.barricade,
            status: outcome.game.status,
            game: outcome.game
        });
    } catch (error) {
        return handleApiError(error, 'barricade action', {
            platform: requirePlatform(platform),
            gameId: params.gameId
        });
    }
};
