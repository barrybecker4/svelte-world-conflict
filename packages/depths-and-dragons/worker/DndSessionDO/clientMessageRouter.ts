import type { GameRecord } from '@dnd/game-core/types';
import {
    pendingLevelUpEventPayload
} from '@dnd/game-core/sheet/progression/levelUpNarrative';
import { pendingLevelUpPreview } from '@dnd/game-core/sheet/progression/pendingLevelUp';
import { dndLog } from '../dndLog';
import { notifyMultiplayerGameUpdate } from '../notifyMultiplayer';
import type { DndWorkerEnv } from '../env';
import type { SessionGameCache } from '../session/gameCache';
import type { TurnDebounce } from '../session/turnDebounce';
import type { Session } from '../session/types';
import { handleChatMessage } from '../session/handleChat';
import {
    buildLevelUpCommittedBroadcast,
    handleLevelUpCommit,
    handleLevelUpPreviewRoll
} from '../session/handleLevelUpCommit';

export type ClientMessageHost = {
    env: DndWorkerEnv;
    gameCache: SessionGameCache;
    turnDebounce: TurnDebounce;
    pauseVotes: Set<string>;
    sendToSession: (sessionId: string, message: unknown) => void;
    broadcastToThread: (
        gameId: string,
        threadId: string,
        message: unknown,
        game?: GameRecord
    ) => void;
    broadcastGameUpdate: (
        gameId: string,
        game: GameRecord,
        envelope: Record<string, unknown>
    ) => void;
    markPlayerPresent: (gameId: string, slot: number) => Promise<void>;
    handlePauseRequest: (gameId: string, playerId: string) => Promise<void>;
    tryCompletePause: (gameId: string) => Promise<void>;
    flushDmTurn: (gameId: string, threadId: string, userBatch: import('@dnd/game-core/types').ChatMessage[]) => Promise<void>;
};

export async function routeClientMessage(
    host: ClientMessageHost,
    sessionId: string,
    session: Session,
    data: Record<string, unknown>
): Promise<void> {
    const type = data.type as string;
    if (type === 'subscribe') {
        session.gameId = String(data.gameId ?? '');
        session.playerId = data.playerId != null ? String(data.playerId) : undefined;
        dndLog(session.gameId, 'ws_subscribe', {
            playerId: session.playerId,
            sessionId,
            hasSnapshot: !!data.gameSnapshot
        });
        const snapshot = data.gameSnapshot;
        if (
            snapshot &&
            typeof snapshot === 'object' &&
            (snapshot as GameRecord).gameId === session.gameId
        ) {
            void host.gameCache.bootstrapGameFromClient(snapshot as GameRecord);
        } else if (session.gameId) {
            void host.gameCache.bootstrapGameFromPages(session.gameId);
        }
        if (session.gameId && session.playerId) {
            const slot = parseInt(session.playerId, 10);
            if (!Number.isNaN(slot)) void host.markPlayerPresent(session.gameId, slot);
        }
        host.sendToSession(sessionId, { type: 'subscribed', gameId: session.gameId });
        return;
    }
    if (type === 'ping') {
        host.sendToSession(sessionId, { type: 'pong' });
        return;
    }
    if (type === 'chat') {
        const result = await handleChatMessage(
            host.env,
            host.gameCache,
            host.turnDebounce,
            data,
            session.gameId,
            session.playerId
        );
        if (result.kind === 'rejected') {
            host.sendToSession(sessionId, {
                type: 'chatRejected',
                message: result.message,
                text: result.text
            });
            return;
        }
        if (result.kind === 'queued') {
            host.broadcastToThread(
                result.gameId,
                result.threadId,
                { type: 'chatAppended', message: result.msg },
                result.game
            );
            host.turnDebounce.schedule(result.gameId, result.threadId, (gid, tid, msgs) =>
                host.flushDmTurn(gid, tid, msgs)
            );
        }
        return;
    }
    if (type === 'pauseRequest') {
        await host.handlePauseRequest(String(data.gameId ?? session.gameId), String(data.playerId ?? session.playerId ?? '0'));
        return;
    }
    if (type === 'pauseAck') {
        const gameId = String(data.gameId ?? session.gameId);
        host.pauseVotes.add(`${gameId}:${String(data.playerId ?? session.playerId ?? '0')}`);
        await host.tryCompletePause(gameId);
        return;
    }
    if (type === 'levelUpPreviewRoll') {
        const result = await handleLevelUpPreviewRoll(
            host.env,
            host.gameCache,
            data,
            session.gameId,
            session.playerId
        );
        if (result.kind === 'hpPreview') {
            host.sendToSession(sessionId, { type: 'levelUpHpPreview', rollTotal: result.rollTotal });
        } else if (result.kind === 'rejected') {
            host.sendToSession(sessionId, { type: 'levelUpRejected', message: result.message });
        }
        return;
    }
    if (type === 'levelUpCommit') {
        const result = await handleLevelUpCommit(
            host.env,
            host.gameCache,
            data,
            session.gameId,
            session.playerId
        );
        if (result.kind === 'rejected') {
            host.sendToSession(sessionId, { type: 'levelUpRejected', message: result.message });
            return;
        }
        if (result.kind !== 'committed') return;
        host.broadcastGameUpdate(result.gameId, result.game, {
            type: 'gameUpdate',
            gameState: result.game,
            timestamp: Date.now()
        });
        void notifyMultiplayerGameUpdate(host.env, result.game);
        for (const msg of buildLevelUpCommittedBroadcast(
            result.game,
            result.threadId,
            result.sheetId,
            result.deltas,
            result.completed,
            result.change,
            result.nextPending
        )) {
            host.broadcastToThread(result.gameId, result.threadId, msg, result.game);
        }
        if (result.nextPending) {
            const sheet = result.game.dnd.sheets[result.sheetId];
            if (sheet) {
                host.broadcastToThread(
                    result.gameId,
                    result.threadId,
                    {
                        type: 'levelUpPending',
                        ...pendingLevelUpEventPayload(
                            result.sheetId,
                            result.nextPending,
                            pendingLevelUpPreview(sheet, result.nextPending)
                        )
                    },
                    result.game
                );
            }
        }
    }
}
