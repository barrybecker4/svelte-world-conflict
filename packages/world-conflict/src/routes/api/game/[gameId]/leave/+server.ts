import { json, type RequestHandler } from '@sveltejs/kit';
import { requirePlatform } from 'multiplayer-framework/server';
import { GameStorage } from '#lib/server/storage/GameStorage.js';
import { leavePendingGame } from '#lib/server/routes/pendingRoster.js';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    const { slotIndex, playerName } = (await request.json()) as { slotIndex: number; playerName?: string };
    if (!Number.isInteger(slotIndex)) return json({ error: 'Invalid slot' }, { status: 400 });
    const storage = GameStorage.create(requirePlatform(platform));
    const game = await storage.getGame(params.gameId!);
    const player = game?.players.find(p => p.slotIndex === slotIndex);
    if (!game || !player) return json({ error: 'Seat not found' }, { status: 404 });
    return leavePendingGame(storage, game, player, playerName);
};
