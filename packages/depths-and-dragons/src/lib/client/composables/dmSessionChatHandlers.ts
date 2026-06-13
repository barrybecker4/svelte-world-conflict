import type { ChatMessage, GameRecord } from '@dnd/game-core/types';
import { canSeeMessage } from '@dnd/game-core/chat/chatVisibility';
import { filterIncomingGame } from '$lib/client/game/applyIncomingGameState';
import type { DmSessionHandlerContext } from './dmSessionContext';

function clearTurnErrors(ctx: DmSessionHandlerContext): void {
    ctx.setDmError(null);
    ctx.setBookkeepingError(null);
    ctx.setSessionWorkerWarning(null);
    ctx.setCastError(null);
    ctx.setSceneImageError(null);
}

function appendChatIfVisible(ctx: DmSessionHandlerContext, m: ChatMessage): void {
    const game = ctx.getGame();
    if (game && canSeeMessage(game, ctx.getPlayerSlot(), m) && !game.dnd.chatTail.some(x => x.id === m.id)) {
        ctx.setGame({
            ...game,
            dnd: { ...game.dnd, chatTail: [...game.dnd.chatTail, m] }
        });
    }
}

export function onGameUpdate(ctx: DmSessionHandlerContext, g: GameRecord): void {
    if (g.status === 'ACTIVE' && ctx.getUiPhase() === 'waiting') {
        ctx.transitionWaitingHostToPlay(g);
        return;
    }
    ctx.syncTheaterFromGame(g);
    ctx.applyGameState(filterIncomingGame(g, ctx.getPlayerSlot()));
}

export function onChatAppended(ctx: DmSessionHandlerContext, m: ChatMessage): void {
    ctx.cancelPostDmStateSync();
    const game = ctx.getGame();
    if (game && canSeeMessage(game, ctx.getPlayerSlot(), m)) {
        ctx.setGame({
            ...game,
            dnd: { ...game.dnd, chatTail: [...game.dnd.chatTail, m] }
        });
    }
    clearTurnErrors(ctx);
    ctx.setDmPhase('queued');
    ctx.setDmTurnStartedAt(Date.now());
    ctx.startDmWatchdog();
}

const LEVEL_UP_CEREMONY_BLOCK =
    'Finish your level-up ceremony before sending more messages.';

export function onChatRejected(ctx: DmSessionHandlerContext, message: string, text: string): void {
    ctx.setCastError(message);
    if (message === LEVEL_UP_CEREMONY_BLOCK) {
        void ctx.loadGame({ silent: true });
    }
    const game = ctx.getGame();
    if (game) {
        ctx.setGame({
            ...game,
            dnd: {
                ...game.dnd,
                chatTail: game.dnd.chatTail.filter(
                    m => !(m.authorSlot === ctx.getPlayerSlot() && m.text === text && m.t > Date.now() - 60_000)
                )
            }
        });
    }
    if (ctx.getDmPhase() === 'queued') ctx.resetDmUi();
}

export function onMovementBlocked(ctx: DmSessionHandlerContext, message: string, _text: string): void {
    ctx.setCastError(message);
}

export function onDmEnd(ctx: DmSessionHandlerContext, m: ChatMessage): void {
    appendChatIfVisible(ctx, m);
    ctx.setStreamingText('');
    ctx.setDmPhase('committing');
    ctx.schedulePostDmStateSync();
}
