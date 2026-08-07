import type { MasteryQuestGameRecord } from '@mastery-quest/game-core/types';
import { assignSlotClaim, getSlotClaim, setSlotConnected } from '@mastery-quest/game-core/gameRecord';
import type { Session, QueuedMessage } from './types';
import type { SessionGameCache } from './gameCache';
import type { TurnDebounce } from './TurnDebounce';
import { sendToSession, broadcastGameUpdate } from './broadcast';
import { saveGameWithRetry } from '../persistence/saveGame';
import type { MqWorkerEnv } from '../env';
import { mqLog, mqWarn } from '../mqLog';

export interface ClientMessageHost {
    env: MqWorkerEnv;
    gameCache: SessionGameCache;
    turnDebounce: TurnDebounce;
    sendToSession: (sessionId: string, message: unknown) => void;
    broadcastGameUpdate: (gameId: string, game: MasteryQuestGameRecord, envelope: Record<string, unknown>) => void;
    markPlayerPresent: (gameId: string, slot: number) => Promise<void>;
    flushTeacherTurn: (gameId: string, slotIndex: number, msgs: QueuedMessage[]) => Promise<void>;
    /** Kick off class intro / personal opening if join notify was missed. */
    ensureOpeningsForSubscriber: (gameId: string, slotIndex: number) => void;
    sessions: Map<string, Session>;
}

export async function routeClientMessage(
    host: ClientMessageHost,
    sessionId: string,
    session: Session,
    data: Record<string, unknown>
): Promise<void> {
    const type = data.type as string;

    switch (type) {
        case 'subscribe':
            await handleSubscribe(host, sessionId, session, data);
            break;
        case 'answer':
        case 'question':
        case 'helpRequest':
            await handleStudentMessage(host, sessionId, session, data, type as QueuedMessage['kind']);
            break;
        case 'ping':
            host.sendToSession(sessionId, { type: 'pong' });
            break;
        default:
            mqWarn(session.gameId, 'unknown_client_message', { type });
    }
}

async function handleSubscribe(
    host: ClientMessageHost,
    sessionId: string,
    session: Session,
    data: Record<string, unknown>
): Promise<void> {
    const gameId = (data.gameId as string) ?? session.gameId;
    const slotIndex = typeof data.slotIndex === 'number' ? data.slotIndex : undefined;
    const claimId = data.claimId as string | undefined;

    session.gameId = gameId;
    session.slotIndex = slotIndex;

    const game = await host.gameCache.loadGameForSession(gameId);
    if (!game) {
        host.sendToSession(sessionId, { type: 'error', error: 'Game not found' });
        return;
    }

    if (slotIndex != null && claimId) {
        const storedClaim = getSlotClaim(game, slotIndex);
        if (storedClaim && storedClaim !== claimId) {
            host.sendToSession(sessionId, { type: 'error', error: 'Invalid slot claim' });
            return;
        }
        if (!storedClaim) {
            assignSlotClaim(game, slotIndex, claimId);
        }
        setSlotConnected(game, slotIndex, true);
        host.gameCache.rememberGame(game);
    }

    mqLog(gameId, 'subscribe', { slotIndex });
    // Send subscribed before any shared-worker I/O so a hung :8787 cannot block the UI.
    host.sendToSession(sessionId, { type: 'subscribed', gameState: game });

    if (slotIndex != null && claimId) {
        void (async () => {
            try {
                await saveGameWithRetry(host.env, game);
                host.gameCache.rememberGame(game);
            } catch {
                // best-effort persistence
            }
            void host.markPlayerPresent(gameId, slotIndex);
        })();
    }

    // If Pages cancelled the join notify, openings never ran — start them on subscribe.
    if (slotIndex != null && game.status === 'ACTIVE' && game.playerRoles[String(slotIndex)] === 'student') {
        host.ensureOpeningsForSubscriber(gameId, slotIndex);
    }
}

async function handleStudentMessage(
    host: ClientMessageHost,
    sessionId: string,
    session: Session,
    data: Record<string, unknown>,
    kind: QueuedMessage['kind']
): Promise<void> {
    const { gameId, slotIndex } = session;
    if (slotIndex == null) {
        host.sendToSession(sessionId, { type: 'error', error: 'Not subscribed to a slot' });
        return;
    }

    const game = await host.gameCache.loadGameForSession(gameId);
    if (!game || game.status !== 'ACTIVE') {
        host.sendToSession(sessionId, { type: 'error', error: 'Game not active' });
        return;
    }

    const role = game.playerRoles[String(slotIndex)];
    if (role !== 'student') {
        host.sendToSession(sessionId, { type: 'error', error: 'Observers cannot send answers' });
        return;
    }

    const text = (data.text as string)?.trim();
    if (!text) return;

    const msg: QueuedMessage = {
        gameId,
        slotIndex,
        text,
        kind,
        timestamp: Date.now()
    };

    host.turnDebounce.enqueue(msg);
    host.turnDebounce.schedule(gameId, slotIndex, (gid, slot, msgs) => host.flushTeacherTurn(gid, slot, msgs));

    host.sendToSession(sessionId, { type: 'messageQueued' });
}
