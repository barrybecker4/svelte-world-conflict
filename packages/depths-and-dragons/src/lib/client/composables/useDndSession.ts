import { GameWebSocketClient } from '$lib/client/GameWebSocketClient';
import type { ChatMessage, GameRecord, PendingLevelUp, TheaterRollBatch } from '@dnd/game-core/types';
import type { LevelUpChange } from '@dnd/game-core/sheet/progression/levelAdvancement';
import type { SheetDelta } from '@dnd/game-core/bookkeeping/schema';

export interface DndSessionCallbacks {
    onGameUpdate?: (game: GameRecord) => void;
    onChatAppended?: (message: ChatMessage) => void;
    onChatRejected?: (message: string, text: string) => void;
    onMovementBlocked?: (message: string, text: string) => void;
    onRollsResolved?: (batch: TheaterRollBatch) => void;
    onDmStart?: (model: string) => void;
    onDmToken?: (text: string) => void;
    onDmEnd?: (message: ChatMessage) => void;
    onDmError?: (message: string) => void;
    onBookkeepingError?: (message: string) => void;
    onSessionWorkerWarning?: (message: string) => void;
    onSceneImageError?: (message: string) => void;
    onSceneImage?: (url: string, prompt: string, threadId?: string) => void;
    onPaused?: () => void;
    onResumed?: (game: GameRecord) => void;
    onGameCompleted?: (outcome: 'success' | 'failure') => void;
    onLevelUpPending?: (payload: {
        sheetId: string;
        pending: PendingLevelUp;
        preview: LevelUpChange;
    }) => void;
    onLevelUpCommitted?: (payload: {
        sheetId: string;
        deltas: SheetDelta[];
        completed: boolean;
        change: LevelUpChange;
        nextPending?: { sheetId: string; pending: PendingLevelUp; preview: LevelUpChange };
    }) => void;
    onLevelUpHpPreview?: (rollTotal: number) => void;
    onLevelUpRejected?: (message: string) => void;
    onConnected?: () => void;
    onDisconnected?: () => void;
}

export function useDndSession(getPlayerId: () => string, callbacks: DndSessionCallbacks = {}) {
    let client: GameWebSocketClient | null = null;

    function attachHandlers(c: GameWebSocketClient): void {
        c.onGameUpdate((data) => {
            callbacks.onGameUpdate?.(data as GameRecord);
        });
        c.on('chatAppended', (data: { message: ChatMessage }) => {
            callbacks.onChatAppended?.(data.message);
        });
        c.on('chatRejected', (data: { message: string; text: string }) => {
            callbacks.onChatRejected?.(data.message, data.text);
        });
        c.on('movementBlocked', (data: { message: string; text: string }) => {
            callbacks.onMovementBlocked?.(data.message, data.text);
        });
        c.on('rollsResolved', (data: { batch: TheaterRollBatch; threadId?: string }) => {
            callbacks.onRollsResolved?.(data.batch);
        });
        c.on('dmNarrativeStart', (data: { model?: string }) => {
            callbacks.onDmStart?.(data.model ?? '');
        });
        c.on('dmNarrative', (data: { kind: string; text: string }) => {
            if (data.kind === 'token') callbacks.onDmToken?.(data.text);
        });
        c.on('dmNarrativeEnd', (data: { message: ChatMessage }) => {
            callbacks.onDmEnd?.(data.message);
        });
        c.on('dmNarrativeError', (data: { message: string }) => {
            callbacks.onDmError?.(data.message);
        });
        c.on('bookkeepingError', (data: { message: string }) => {
            callbacks.onBookkeepingError?.(data.message);
        });
        c.on('sessionWorkerWarning', (data: { message: string }) => {
            callbacks.onSessionWorkerWarning?.(data.message);
        });
        c.on('sceneImageError', (data: { message: string }) => {
            callbacks.onSceneImageError?.(data.message);
        });
        c.on('sceneImage', (data: { url: string; prompt: string; threadId?: string }) => {
            callbacks.onSceneImage?.(data.url, data.prompt, data.threadId);
        });
        c.on('gamePaused', () => callbacks.onPaused?.());
        c.on('gameResumed', (data: { game: GameRecord }) => callbacks.onResumed?.(data.game));
        c.on('gameCompleted', (data: { outcome: 'success' | 'failure' }) =>
            callbacks.onGameCompleted?.(data.outcome)
        );
        c.on(
            'levelUpPending',
            (data: { sheetId: string; pending: PendingLevelUp; preview: LevelUpChange }) => {
                callbacks.onLevelUpPending?.(data);
            }
        );
        c.on(
            'levelUpCommitted',
            (data: {
                sheetId: string;
                deltas: SheetDelta[];
                completed: boolean;
                change: LevelUpChange;
                nextPending?: { sheetId: string; pending: PendingLevelUp; preview: LevelUpChange };
            }) => {
                callbacks.onLevelUpCommitted?.(data);
            }
        );
        c.on('levelUpHpPreview', (data: { rollTotal: number }) => {
            callbacks.onLevelUpHpPreview?.(data.rollTotal);
        });
        c.on('levelUpRejected', (data: { message: string }) => {
            callbacks.onLevelUpRejected?.(data.message);
        });
        c.onConnected(() => callbacks.onConnected?.());
        c.onDisconnected(() => callbacks.onDisconnected?.());
    }

    async function connect(gameId: string, gameSnapshot?: GameRecord): Promise<void> {
        client?.disconnect();
        client = new GameWebSocketClient(getPlayerId());
        attachHandlers(client);
        const extras = gameSnapshot ? { gameSnapshot } : undefined;
        await client.connect(gameId, extras);
    }

    function disconnect(): void {
        client?.disconnect();
        client = null;
    }

    function sendChat(
        gameId: string,
        text: string,
        kind: 'speech' | 'action' | 'ooc' = 'speech',
        movementIntent?: import('@dnd/game-core/turn/plan/playerBeatPlan').MovementIntent,
        oocIntent?: import('@dnd/game-core/chat/oocIntent').OocIntent
    ): void {
        client?.sendChat(gameId, getPlayerId(), text, kind, movementIntent, oocIntent);
    }

    function requestPause(gameId: string): void {
        client?.requestPause(gameId, getPlayerId());
    }

    function commitLevelUp(
        gameId: string,
        step: 'hp' | 'asi' | 'spell',
        choices: Record<string, unknown>
    ): void {
        client?.commitLevelUp(gameId, getPlayerId(), step, choices);
    }

    function previewLevelUpHpRoll(gameId: string): void {
        client?.previewLevelUpHpRoll(gameId, getPlayerId());
    }

    return { connect, disconnect, sendChat, requestPause, commitLevelUp, previewLevelUpHpRoll };
}
