import type { RequestHandler } from './$types';
import { createRoomCodeLookupHandler } from 'multiplayer-framework/server';
import { GameStorage } from '#lib/server/storage/GameStorage.js';
import { roomCodes } from '#lib/server/storage/roomCodes.js';

export const GET: RequestHandler = createRoomCodeLookupHandler(roomCodes, (gameId, platform) =>
    GameStorage.create(platform).getGame(gameId)
);
