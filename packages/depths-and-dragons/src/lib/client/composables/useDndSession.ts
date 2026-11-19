import { GameWebSocketClient } from '#lib/client/GameWebSocketClient.js';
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
    onLevelUpPending?: (payload: { sheetId: string; pending: PendingLevelUp; preview: LevelUpChange }) => void;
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

type EventBinder = (c: GameWebSocketClient, callbacks: DndSessionCallbacks) => void;

const EVENT_BINDERS: EventBinder[] = [
    (c, cb) => c.onGameUpdate(data => cb.onGameUpdate?.(data as GameRecord)),
    (c, cb) => c.on('chatAppended', (data: { message: ChatMessage }) => cb.onChatAppended?.(data.message)),
    (c, cb) =>
        c.on('chatRejected', (data: { message: string; text: string }) => cb.onChatRejected?.(data.message, data.text)),
    (c, cb) =>
        c.on('movementBlocked', (data: { message: string; text: string }) =>
            cb.onMovementBlocked?.(data.message, data.text)
        ),
    (c, cb) => c.on('rollsResolved', (data: { batch: TheaterRollBatch }) => cb.onRollsResolved?.(data.batch)),
    (c, cb) => c.on('dmNarrativeStart', (data: { model?: string }) => cb.onDmStart?.(data.model ?? '')),
    (c, cb) =>
        c.on('dmNarrative', (data: { kind: string; text: string }) => {
            if (data.kind === 'token') cb.onDmToken?.(data.text);
        }),
    (c, cb) => c.on('dmNarrativeEnd', (data: { message: ChatMessage }) => cb.onDmEnd?.(data.message)),
    (c, cb) => c.on('dmNarrativeError', (data: { message: string }) => cb.onDmError?.(data.message)),
    (c, cb) => c.on('bookkeepingError', (data: { message: string }) => cb.onBookkeepingError?.(data.message)),
    (c, cb) => c.on('sessionWorkerWarning', (data: { message: string }) => cb.onSessionWorkerWarning?.(data.message)),
    (c, cb) => c.on('sceneImageError', (data: { message: string }) => cb.onSceneImageError?.(data.message)),
    (c, cb) =>
        c.on('sceneImage', (data: { url: string; prompt: string; threadId?: string }) =>
            cb.onSceneImage?.(data.url, data.prompt, data.threadId)
        ),
    (c, cb) => c.on('gamePaused', () => cb.onPaused?.()),
    (c, cb) => c.on('gameResumed', (data: { game: GameRecord }) => cb.onResumed?.(data.game)),
    (c, cb) => c.on('gameCompleted', (data: { outcome: 'success' | 'failure' }) => cb.onGameCompleted?.(data.outcome)),
    (c, cb) =>
        c.on('levelUpPending', (data: { sheetId: string; pending: PendingLevelUp; preview: LevelUpChange }) =>
            cb.onLevelUpPending?.(data)
        ),
    (c, cb) =>
        c.on(
            'levelUpCommitted',
            (data: {
                sheetId: string;
                deltas: SheetDelta[];
                completed: boolean;
                change: LevelUpChange;
                nextPending?: { sheetId: string; pending: PendingLevelUp; preview: LevelUpChange };
            }) => cb.onLevelUpCommitted?.(data)
        ),
    (c, cb) => c.on('levelUpHpPreview', (data: { rollTotal: number }) => cb.onLevelUpHpPreview?.(data.rollTotal)),
    (c, cb) => c.on('levelUpRejected', (data: { message: string }) => cb.onLevelUpRejected?.(data.message)),
    (c, cb) => c.onConnected(() => cb.onConnected?.()),
    (c, cb) => c.onDisconnected(() => cb.onDisconnected?.())
];

function attachHandlers(c: GameWebSocketClient, callbacks: DndSessionCallbacks): void {
    for (const bind of EVENT_BINDERS) bind(c, callbacks);
}

export function useDndSession(getPlayerId: () => string, callbacks: DndSessionCallbacks = {}) {
    let client: GameWebSocketClient | null = null;

    async function connect(gameId: string, gameSnapshot?: GameRecord): Promise<void> {
        client?.disconnect();
        client = new GameWebSocketClient(getPlayerId());
        attachHandlers(client, callbacks);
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

    function commitLevelUp(gameId: string, step: 'hp' | 'asi' | 'spell', choices: Record<string, unknown>): void {
        client?.commitLevelUp(gameId, getPlayerId(), step, choices);
    }

    function previewLevelUpHpRoll(gameId: string): void {
        client?.previewLevelUpHpRoll(gameId, getPlayerId());
    }

    return { connect, disconnect, sendChat, requestPause, commitLevelUp, previewLevelUpHpRoll };
}
