import type { DmSessionHandlerContext } from './dmSessionContext';

export function onConnected(ctx: DmSessionHandlerContext): void {
    const was = ctx.getSessionConnected();
    ctx.setSessionConnected(true);
    ctx.setSessionConnectError(null);
    if (!was) {
        void ctx.loadGame({ silent: true }).catch(() => {
            ctx.setSessionConnected(false);
        });
    }
    ctx.syncPollIfNeeded();
}

export function onDisconnected(ctx: DmSessionHandlerContext): void {
    ctx.setSessionConnected(false);
    ctx.syncPollIfNeeded();
}
