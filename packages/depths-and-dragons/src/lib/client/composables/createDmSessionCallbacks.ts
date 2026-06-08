import type { DmPhase } from '$lib/client/dmPhase';
import type { DndSessionCallbacks } from '$lib/client/composables/useDndSession';
import { filterIncomingGame, mergePendingLevelUpIntoGame, applyLevelUpCommittedToGame } from '$lib/client/game/applyIncomingGameState';
import { canSeeMessage } from '@dnd/game-core/chat/chatVisibility';
import { activeThreadIdForSlot } from '@dnd/game-core/party/partyLayout';
import type { ChatMessage, GameRecord, PendingLevelUp, TheaterRollBatch } from '@dnd/game-core/types';
import type { LevelUpChange } from '@dnd/game-core/sheet/progression/levelAdvancement';
import type { SheetDelta } from '@dnd/game-core/bookkeeping/schema';

export type GameUiPhase = 'loading' | 'waiting' | 'pickPlayer' | 'playing' | 'error';

export interface DmSessionHandlerContext {
    getPlayerSlot: () => number;
    getGame: () => GameRecord | null;
    getUiPhase: () => GameUiPhase;
    getDmPhase: () => DmPhase;
    getDmTurnStartedAt: () => number | null;
    setGame: (game: GameRecord | null) => void;
    setDmPhase: (phase: DmPhase) => void;
    setDmError: (message: string | null) => void;
    setStreamingText: (text: string) => void;
    appendStreamingText: (token: string) => void;
    setDmModel: (model: string) => void;
    setDmTurnStartedAt: (startedAt: number | null) => void;
    setBookkeepingError: (message: string | null) => void;
    setSessionWorkerWarning: (message: string | null) => void;
    setCastError: (message: string | null) => void;
    setSceneImageError: (message: string | null) => void;
    setGameOutcome: (outcome: 'success' | 'failure' | null) => void;
    getSessionConnected: () => boolean;
    setSessionConnected: (connected: boolean) => void;
    setSessionConnectError: (message: string | null) => void;
    applyGameState: (game: GameRecord, opts?: { resetDm?: boolean }) => void;
    resetDmUi: () => void;
    startDmWatchdog: () => void;
    stopDmWatchdog: () => void;
    cancelPostDmStateSync: () => void;
    schedulePostDmStateSync: () => void;
    rememberSceneImage: (url: string, threadId: string) => void;
    transitionWaitingHostToPlay: (game: GameRecord) => void;
    loadGame: (opts?: { silent?: boolean }) => Promise<void>;
    syncPollIfNeeded: () => void;
    onRollsResolved: (batch: TheaterRollBatch) => void;
    syncTheaterFromGame: (game: GameRecord) => void;
    resetLevelUpHpRoll: () => void;
    setLevelUpHpRollTotal: (total: number) => void;
    setLevelUpHpRolling: (rolling: boolean) => void;
    setLevelUpRejected: (message: string) => void;
}

export function createDmSessionCallbacks(ctx: DmSessionHandlerContext): DndSessionCallbacks {
    return {
        onGameUpdate: (g) => {
            if (g.status === 'ACTIVE' && ctx.getUiPhase() === 'waiting') {
                ctx.transitionWaitingHostToPlay(g);
                return;
            }
            ctx.syncTheaterFromGame(g);
            ctx.applyGameState(filterIncomingGame(g, ctx.getPlayerSlot()));
        },
        onChatAppended: (m) => {
            ctx.cancelPostDmStateSync();
            const game = ctx.getGame();
            if (game && canSeeMessage(game, ctx.getPlayerSlot(), m)) {
                ctx.setGame({
                    ...game,
                    dnd: { ...game.dnd, chatTail: [...game.dnd.chatTail, m] }
                });
            }
            ctx.setDmError(null);
            ctx.setBookkeepingError(null);
            ctx.setSessionWorkerWarning(null);
            ctx.setCastError(null);
            ctx.setSceneImageError(null);
            ctx.setDmPhase('queued');
            ctx.setDmTurnStartedAt(Date.now());
            ctx.startDmWatchdog();
        },
        onChatRejected: (message, text) => {
            ctx.setCastError(message);
            const game = ctx.getGame();
            if (game) {
                ctx.setGame({
                    ...game,
                    dnd: {
                        ...game.dnd,
                        chatTail: game.dnd.chatTail.filter(
                            (m) =>
                                !(
                                    m.authorSlot === ctx.getPlayerSlot() &&
                                    m.text === text &&
                                    m.t > Date.now() - 60_000
                                )
                        )
                    }
                });
            }
            if (ctx.getDmPhase() === 'queued') {
                ctx.resetDmUi();
            }
        },
        onMovementBlocked: (message) => {
            ctx.setCastError(message);
        },
        onRollsResolved: (batch) => {
            ctx.onRollsResolved(batch);
        },
        onDmStart: (model) => {
            ctx.setBookkeepingError(null);
            ctx.setSessionWorkerWarning(null);
            ctx.setSceneImageError(null);
            ctx.setDmPhase('preparing');
            if (model) ctx.setDmModel(model);
            if (ctx.getDmTurnStartedAt() === null) ctx.setDmTurnStartedAt(Date.now());
        },
        onDmToken: (t) => {
            ctx.setDmPhase('writing');
            ctx.appendStreamingText(t);
        },
        onDmEnd: (m) => {
            appendDmMessageIfVisible(ctx, m);
            ctx.setStreamingText('');
            ctx.setDmPhase('committing');
            ctx.schedulePostDmStateSync();
        },
        onDmError: (message) => {
            console.warn('[DndGame] DM error from session worker:', message);
            ctx.setDmPhase('error');
            ctx.setDmError(message);
            ctx.setStreamingText('');
            ctx.stopDmWatchdog();
        },
        onBookkeepingError: (message) => {
            console.warn('[DndGame] Bookkeeping failed:', message);
            ctx.setBookkeepingError(message);
        },
        onSessionWorkerWarning: (message) => {
            console.warn('[DndGame] Session worker warning:', message);
            ctx.setSessionWorkerWarning(message);
        },
        onSceneImageError: (message) => {
            console.warn('[DndGame] Scene image failed:', message);
            ctx.setSceneImageError(message);
        },
        onSceneImage: (url, _prompt, threadId) => {
            const game = ctx.getGame();
            if (!game?.dnd.party) return;
            const tid = threadId ?? activeThreadIdForSlot(game.dnd.party, ctx.getPlayerSlot());
            ctx.rememberSceneImage(url, tid);
            ctx.setSceneImageError(null);
        },
        onResumed: (g) => {
            ctx.syncTheaterFromGame(g);
            ctx.applyGameState(filterIncomingGame(g, ctx.getPlayerSlot()));
        },
        onGameCompleted: (outcome) => {
            ctx.setGameOutcome(outcome);
            const game = ctx.getGame();
            if (game) {
                ctx.setGame({ ...game, status: 'COMPLETED' });
            }
            ctx.resetDmUi();
        },
        onPaused: () => {
            const game = ctx.getGame();
            if (game) ctx.setGame({ ...game, status: 'PAUSED' });
        },
        onConnected: () => {
            const was = ctx.getSessionConnected();
            ctx.setSessionConnected(true);
            ctx.setSessionConnectError(null);
            if (!was) void ctx.loadGame({ silent: true }).catch(() => {});
            ctx.syncPollIfNeeded();
        },
        onDisconnected: () => {
            ctx.setSessionConnected(false);
            ctx.syncPollIfNeeded();
        },
        onLevelUpPending: (payload) => {
            ctx.resetLevelUpHpRoll();
            const game = ctx.getGame();
            if (!game) return;
            ctx.setGame(mergePendingLevelUpIntoGame(game, payload.sheetId, payload.pending));
        },
        onLevelUpHpPreview: (rollTotal) => {
            ctx.setLevelUpHpRollTotal(rollTotal);
        },
        onLevelUpRejected: (message) => {
            ctx.setLevelUpRejected(message);
        },
        onLevelUpCommitted: (payload) => {
            ctx.resetLevelUpHpRoll();
            const game = ctx.getGame();
            if (!game) return;
            const nextPending =
                payload.nextPending && payload.sheetId === String(ctx.getPlayerSlot())
                    ? payload.nextPending.pending
                    : undefined;
            ctx.setGame(
                applyLevelUpCommittedToGame(game, payload.sheetId, payload.completed, nextPending)
            );
        }
    };
}

function appendDmMessageIfVisible(ctx: DmSessionHandlerContext, m: ChatMessage): void {
    const game = ctx.getGame();
    if (
        game &&
        canSeeMessage(game, ctx.getPlayerSlot(), m) &&
        !game.dnd.chatTail.some((x) => x.id === m.id)
    ) {
        ctx.setGame({
            ...game,
            dnd: { ...game.dnd, chatTail: [...game.dnd.chatTail, m] }
        });
    }
}
