/**
 * Client-side WebSocket utilities for multiplayer games
 */

export {
    WebSocketClient,
    computeReconnectDelayMs,
    RECONNECT_BASE_DELAY_MS,
    RECONNECT_MAX_DELAY_MS,
    type ReconnectStatus
} from './WebSocketClient';
export {
    createTickRoomMatchSession,
    type TickRoomMatchPhaseState,
    type TickRoomMatchRoomPort,
    type TickRoomMatchSyncPort,
    type TickRoomMatchSession,
    type TickRoomMatchSessionConfig,
    type TickRoomClientDriveConfig
} from './tickRoomMatchSession';
export {
    createLocalTickSession,
    type LocalTickSession,
    type LocalTickSessionConfig,
    type LocalTickSyncPort,
    type LocalTickTimingSample
} from './localTickSession';
export {
    TickRoomWebSocketClient,
    createTickRoomWebSocketClient,
    MAX_PENDING_ACTIONS,
    type TickRoomOutgoingMessage,
    type TickRoomSubmitActionMessage
} from './tickRoomWebSocketClient';
export { createScreenWakeLock, type ScreenWakeLockController } from './screenWakeLock';
export { NetworkDiagnostics, type DiagSnapshot, type UpdateRecord } from './diagnostics/NetworkDiagnostics';
export {
    advanceRenderSnapshots,
    createRenderPositionsRef,
    extrapolatePositionSnapshot,
    lerpPositionSnapshot,
    resolveEntityRenderPose,
    resolveLerpStartSnapshot,
    resolveProjectileRenderPos,
    sampleRenderSnapshot,
    type EntityPose,
    type PositionSnapshot,
    type ProjectilePose,
    type RenderPositionsRef,
    type SnapshotWorld,
    type TimedPositionSnapshot
} from './interpolation/snapshotInterpolation';
export { shouldPushRenderSnapshot } from './interpolation/renderSnapshot';
// Note: MessageHandler is an internal implementation detail of WebSocketClient.
// Exporting it encouraged apps to wire an outdated API (setMessageHandler/subscribe),
// so we keep it private to avoid confusion. Use WebSocketClient's `onGameUpdate`, `onGameStarted`, etc.
