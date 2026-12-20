import { createRoomCodeRegistry } from 'multiplayer-framework/shared';
import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';

export const roomCodes = createRoomCodeRegistry(WEBSOCKET_CONFIG, 'world-conflict', import.meta.env.DEV);
