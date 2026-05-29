import type { GameRecord } from '../../src/lib/game/types';
import { ensurePartyLayout } from '../../src/lib/game/party/partyMigration';
import { activeThreadIdForSlot } from '../../src/lib/game/party/partyLayout';
import { filterGameRecordForSlot } from '../../src/lib/game/chat/chatVisibility';
import type { Session } from './types';

export function sendToSession(
    sessions: Map<string, Session>,
    sessionId: string,
    message: unknown
): void {
    const session = sessions.get(sessionId);
    if (session?.ws.readyState === WebSocket.OPEN) {
        session.ws.send(JSON.stringify(message));
    }
}

export function broadcastToGame(
    sessions: Map<string, Session>,
    gameId: string,
    message: unknown
): void {
    const payload = JSON.stringify(message);
    for (const [, session] of sessions) {
        if (session.gameId === gameId && session.ws.readyState === WebSocket.OPEN) {
            session.ws.send(payload);
        }
    }
}

export function broadcastGameUpdate(
    sessions: Map<string, Session>,
    gameId: string,
    game: GameRecord,
    envelope: Record<string, unknown>
): void {
    ensurePartyLayout(game.dnd);
    for (const [, session] of sessions) {
        if (session.gameId !== gameId || session.ws.readyState !== WebSocket.OPEN) continue;
        if (session.playerId == null) {
            session.ws.send(JSON.stringify(envelope));
            continue;
        }
        const slot = parseInt(session.playerId, 10);
        if (Number.isNaN(slot)) continue;
        const filtered = filterGameRecordForSlot(game, slot);
        session.ws.send(JSON.stringify({ ...envelope, gameState: filtered }));
    }
}

export function broadcastToThread(
    sessions: Map<string, Session>,
    loadGameForSession: (gameId: string) => Promise<GameRecord | null>,
    gameId: string,
    threadId: string,
    message: unknown,
    game?: GameRecord
): void {
    const deliver = (g: GameRecord) => {
        ensurePartyLayout(g.dnd);
        const payload = JSON.stringify(message);
        for (const [, session] of sessions) {
            if (session.gameId !== gameId || session.ws.readyState !== WebSocket.OPEN) continue;
            if (!session.playerId) {
                session.ws.send(payload);
                continue;
            }
            const slot = parseInt(session.playerId, 10);
            if (Number.isNaN(slot)) continue;
            if (activeThreadIdForSlot(g.dnd.party!, slot) === threadId) {
                session.ws.send(payload);
            }
        }
    };
    if (game) {
        deliver(game);
        return;
    }
    void loadGameForSession(gameId).then((g) => {
        if (g) deliver(g);
    });
}
