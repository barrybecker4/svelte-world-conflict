import { createRoomCodeLookupHandler } from 'multiplayer-framework/server';
import { GameStorage, roomCodes } from '#lib/server/storage/GameStorage.js';

export const GET = createRoomCodeLookupHandler(roomCodes, (gameId, platform) =>
    GameStorage.create(platform).getGame(gameId)
);
