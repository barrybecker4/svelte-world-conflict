import type { DndSessionCallbacks } from '#lib/client/composables/useDndSession.js';
import type { DmSessionHandlerContext } from './dmSessionContext';
import { onChatAppended, onChatRejected, onDmEnd, onGameUpdate, onMovementBlocked } from './dmSessionChatHandlers';
import {
    onBookkeepingError,
    onDmError,
    onDmStart,
    onDmToken,
    onGameCompleted,
    onPaused,
    onResumed,
    onSceneImage,
    onSceneImageError,
    onSessionWorkerWarning
} from './dmSessionDmHandlers';
import {
    onLevelUpCommitted,
    onLevelUpHpPreview,
    onLevelUpPending,
    onLevelUpRejected
} from './dmSessionLevelUpHandlers';
import { onConnected, onDisconnected } from './dmSessionConnectionHandlers';

export type { GameUiPhase, DmSessionHandlerContext } from './dmSessionContext';

export function createDmSessionCallbacks(ctx: DmSessionHandlerContext): DndSessionCallbacks {
    return {
        onGameUpdate: g => onGameUpdate(ctx, g),
        onChatAppended: m => onChatAppended(ctx, m),
        onChatRejected: (message, text) => onChatRejected(ctx, message, text),
        onMovementBlocked: (message, text) => onMovementBlocked(ctx, message, text),
        onRollsResolved: batch => ctx.onRollsResolved(batch),
        onDmStart: model => onDmStart(ctx, model),
        onDmToken: t => onDmToken(ctx, t),
        onDmEnd: m => onDmEnd(ctx, m),
        onDmError: message => onDmError(ctx, message),
        onBookkeepingError: message => onBookkeepingError(ctx, message),
        onSessionWorkerWarning: message => onSessionWorkerWarning(ctx, message),
        onSceneImageError: message => onSceneImageError(ctx, message),
        onSceneImage: (url, prompt, threadId) => onSceneImage(ctx, url, prompt, threadId),
        onResumed: g => onResumed(ctx, g),
        onGameCompleted: outcome => onGameCompleted(ctx, outcome),
        onPaused: () => onPaused(ctx),
        onConnected: () => onConnected(ctx),
        onDisconnected: () => onDisconnected(ctx),
        onLevelUpPending: payload => onLevelUpPending(ctx, payload),
        onLevelUpHpPreview: rollTotal => onLevelUpHpPreview(ctx, rollTotal),
        onLevelUpRejected: message => onLevelUpRejected(ctx, message),
        onLevelUpCommitted: payload => onLevelUpCommitted(ctx, payload)
    };
}
