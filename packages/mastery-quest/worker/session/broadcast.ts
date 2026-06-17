import type { MasteryQuestGameRecord } from '@mastery-quest/game-core/types';
import {
    filterGameRecordForSlot,
    filterGameRecordForObserver
} from '@mastery-quest/game-core/visibility';
import { getObserverSlotIndices } from '@mastery-quest/game-core/mastery';
import type { Session } from './types';

function send(ws: WebSocket, message: unknown): void {
    try {
        ws.send(JSON.stringify(message));
    } catch {
        // disconnected
    }
}

export function sendToSession(
    sessions: Map<string, Session>,
    sessionId: string,
    message: unknown
): void {
    const session = sessions.get(sessionId);
    if (session) send(session.ws, message);
}

export function broadcastToGame(
    sessions: Map<string, Session>,
    gameId: string,
    message: unknown
): void {
    for (const session of sessions.values()) {
        if (session.gameId === gameId) send(session.ws, message);
    }
}

export function broadcastToSlot(
    sessions: Map<string, Session>,
    gameId: string,
    slotIndex: number,
    message: unknown
): void {
    for (const session of sessions.values()) {
        if (session.gameId === gameId && session.slotIndex === slotIndex) {
            send(session.ws, message);
        }
    }
}

/** Send to a specific student slot AND all observers. */
export function broadcastToSlotAndObservers(
    sessions: Map<string, Session>,
    gameId: string,
    targetSlot: number,
    message: unknown,
    game: MasteryQuestGameRecord
): void {
    const observerSlots = new Set(getObserverSlotIndices(game));
    for (const session of sessions.values()) {
        if (session.gameId !== gameId) continue;
        if (session.slotIndex === targetSlot || observerSlots.has(session.slotIndex!)) {
            send(session.ws, message);
        }
    }
}

/** Send filtered game record to each connected slot. */
export function broadcastGameUpdate(
    sessions: Map<string, Session>,
    gameId: string,
    game: MasteryQuestGameRecord,
    envelope: Record<string, unknown>
): void {
    const observerSlots = new Set(getObserverSlotIndices(game));
    const sent = new Set<number>();

    for (const session of sessions.values()) {
        if (session.gameId !== gameId || session.slotIndex == null) continue;
        const slot = session.slotIndex;
        if (sent.has(slot)) continue;
        sent.add(slot);

        const filtered = observerSlots.has(slot)
            ? filterGameRecordForObserver(game)
            : filterGameRecordForSlot(game, slot);

        send(session.ws, { ...envelope, gameState: filtered });
    }
}
