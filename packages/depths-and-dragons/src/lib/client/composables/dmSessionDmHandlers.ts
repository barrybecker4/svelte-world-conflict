import type { ChatMessage, GameRecord } from '@dnd/game-core/types';
import { activeThreadIdForSlot, MAIN_THREAD_ID } from '@dnd/game-core/party/partyLayout';
import { filterIncomingGame } from '#lib/client/game/applyIncomingGameState.js';
import type { DmSessionHandlerContext } from './dmSessionContext';

export function onDmStart(ctx: DmSessionHandlerContext, model: string): void {
    ctx.setBookkeepingError(null);
    ctx.setSessionWorkerWarning(null);
    ctx.setSceneImageError(null);
    ctx.setDmPhase('preparing');
    if (model) ctx.setDmModel(model);
    if (ctx.getDmTurnStartedAt() === null) ctx.setDmTurnStartedAt(Date.now());
}

export function onDmToken(ctx: DmSessionHandlerContext, token: string): void {
    ctx.setDmPhase('writing');
    ctx.appendStreamingText(token);
}

export function onDmError(ctx: DmSessionHandlerContext, message: string): void {
    console.warn('[DndGame] DM error from session worker:', message);
    ctx.setDmPhase('error');
    ctx.setDmError(message);
    ctx.setStreamingText('');
    ctx.stopDmWatchdog();
}

export function onBookkeepingError(ctx: DmSessionHandlerContext, message: string): void {
    console.warn('[DndGame] Bookkeeping failed:', message);
    ctx.setBookkeepingError(message);
}

export function onSessionWorkerWarning(ctx: DmSessionHandlerContext, message: string): void {
    console.warn('[DndGame] Session worker warning:', message);
    ctx.setSessionWorkerWarning(message);
}

export function onSceneImageError(ctx: DmSessionHandlerContext, message: string): void {
    console.warn('[DndGame] Scene image failed:', message);
    ctx.setSceneImageError(message);
}

export function onSceneImage(ctx: DmSessionHandlerContext, url: string, _prompt: string, threadId?: string): void {
    const game = ctx.getGame();
    const tid =
        threadId ??
        (game?.dnd.party ? activeThreadIdForSlot(game.dnd.party, ctx.getPlayerSlot()) : MAIN_THREAD_ID);
    ctx.rememberSceneImage(url, tid);
    ctx.setSceneImageError(null);
}

export function onResumed(ctx: DmSessionHandlerContext, g: GameRecord): void {
    ctx.syncTheaterFromGame(g);
    ctx.applyGameState(filterIncomingGame(g, ctx.getPlayerSlot()));
}

export function onGameCompleted(ctx: DmSessionHandlerContext, outcome: 'success' | 'failure'): void {
    ctx.setGameOutcome(outcome);
    const game = ctx.getGame();
    if (game) ctx.setGame({ ...game, status: 'COMPLETED' });
    ctx.resetDmUi();
}

export function onPaused(ctx: DmSessionHandlerContext): void {
    const game = ctx.getGame();
    if (game) ctx.setGame({ ...game, status: 'PAUSED' });
}
