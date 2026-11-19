import type { PendingLevelUp } from '@dnd/game-core/types';
import type { LevelUpChange } from '@dnd/game-core/sheet/progression/levelAdvancement';
import type { SheetDelta } from '@dnd/game-core/bookkeeping/schema';
import {
    applyLevelUpCommittedToGame,
    applyLevelUpDeltasToGame,
    mergePendingLevelUpIntoGame
} from '#lib/client/game/applyIncomingGameState.js';
import type { DmSessionHandlerContext } from './dmSessionContext';

export function onLevelUpPending(
    ctx: DmSessionHandlerContext,
    payload: { sheetId: string; pending: PendingLevelUp; preview: LevelUpChange }
): void {
    if (payload.pending.hpRollPreview != null) {
        ctx.setLevelUpHpRollTotal(payload.pending.hpRollPreview);
    } else {
        ctx.resetLevelUpHpRoll();
    }
    const game = ctx.getGame();
    if (!game) return;
    ctx.setGame(mergePendingLevelUpIntoGame(game, payload.sheetId, payload.pending));
    void ctx.loadGame({ silent: true });
}

export function onLevelUpHpPreview(ctx: DmSessionHandlerContext, rollTotal: number): void {
    ctx.setLevelUpHpRollTotal(rollTotal);
    const game = ctx.getGame();
    if (!game) return;
    const sheetId = String(ctx.getPlayerSlot());
    const pending = game.dnd.pendingLevelUps?.[sheetId];
    if (!pending) return;
    ctx.setGame(mergePendingLevelUpIntoGame(game, sheetId, { ...pending, hpRollPreview: rollTotal }));
}

export function onLevelUpRejected(ctx: DmSessionHandlerContext, message: string): void {
    ctx.setLevelUpRejected(message);
}

export function onLevelUpCommitted(
    ctx: DmSessionHandlerContext,
    payload: {
        sheetId: string;
        deltas: SheetDelta[];
        completed: boolean;
        change: LevelUpChange;
        nextPending?: { sheetId: string; pending: PendingLevelUp; preview: LevelUpChange };
    }
): void {
    ctx.resetLevelUpHpRoll();
    const game = ctx.getGame();
    if (!game) return;
    const nextPending =
        payload.nextPending && payload.sheetId === String(ctx.getPlayerSlot())
            ? payload.nextPending.pending
            : undefined;
    const withDeltas = applyLevelUpDeltasToGame(game, payload.deltas, payload.change);
    ctx.setGame(applyLevelUpCommittedToGame(withDeltas, payload.sheetId, payload.completed, nextPending));
}
