/**
 * Client-side WebSocket utilities for multiplayer games
 */

export { WebSocketClient } from './WebSocketClient';
export {
    TickRoomWebSocketClient,
    createTickRoomWebSocketClient,
    type TickRoomOutgoingMessage,
    type TickRoomSubmitActionMessage
} from './tickRoomWebSocketClient';
// Note: MessageHandler is an internal implementation detail of WebSocketClient.
// Exporting it encouraged apps to wire an outdated API (setMessageHandler/subscribe),
// so we keep it private to avoid confusion. Use WebSocketClient's `onGameUpdate`, `onGameStarted`, etc.
