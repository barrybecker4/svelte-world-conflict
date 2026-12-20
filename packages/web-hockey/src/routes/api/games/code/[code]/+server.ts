import type { RequestHandler } from './$types';
import { createRoomCodeLookupHandler } from 'multiplayer-framework/server';
import { GameStorage, roomCodes } from '#lib/server/storage/GameStorage.js';

export const GET: RequestHandler = createRoomCodeLookupHandler(roomCodes, (gameId, platform) =>
    GameStorage.create(platform).loadPendingGame(gameId)
);
