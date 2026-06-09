import type { GameRecord } from '@dnd/game-core/types';
import { bumpLastUpdateAt } from '@dnd/game-core/game/gameVersion';
import {
    isSlotConnected,
    releaseSlotPresence,
    touchSlotConnection
} from '@dnd/game-core/player/slotClaims';
import type { GameStorage } from '../storage/GameStorage';
import { VersionConflictError } from '../storage/GameStorage';

export type PlayerSlotEventType = 'disconnect' | 'presence';

export type PlayerSlotEventRequest = {
    type: PlayerSlotEventType;
    slot: number;
};

export type PlayerSlotEventResult =
    | { ok: true; notify: boolean; game?: GameRecord }
    | { ok: false; error: unknown };

function parsePlayerSlotEvent(body: {
    playerId?: string;
    type?: string;
    event?: string;
}): PlayerSlotEventRequest | null {
    const eventType = body.type ?? body.event;
    if (eventType !== 'disconnect' && eventType !== 'presence') return null;
    const slot = parseInt(body.playerId ?? '', 10);
    if (Number.isNaN(slot)) return null;
    return { type: eventType, slot };
}

export function parsePlayerSlotEventRequest(body: {
    playerId?: string;
    type?: string;
    event?: string;
}): PlayerSlotEventRequest | null {
    return parsePlayerSlotEvent(body);
}

export function shouldProcessPlayerSlotEvent(game: GameRecord, slot: number): boolean {
    if (game.status !== 'ACTIVE' && game.status !== 'PAUSED') return false;
    const player = game.players[slot];
    return !!player?.name.trim();
}

/** Presence heartbeats are best-effort; disconnect releases presence and retries on conflict. */
export async function handlePlayerSlotEvent(
    storage: GameStorage,
    gameId: string,
    game: GameRecord,
    request: PlayerSlotEventRequest
): Promise<PlayerSlotEventResult> {
    const { type, slot } = request;

    if (type === 'presence') {
        return handlePresenceEvent(storage, game, slot);
    }

    return handleDisconnectEvent(storage, gameId, game, slot);
}

async function handlePresenceEvent(
    storage: GameStorage,
    game: GameRecord,
    slot: number
): Promise<PlayerSlotEventResult> {
    touchSlotConnection(game, slot);
    const expected = bumpLastUpdateAt(game);
    try {
        await storage.saveGame(game, expected);
    } catch (error) {
        if (error instanceof VersionConflictError) {
            return { ok: true, notify: false };
        }
        return { ok: false, error };
    }
    return { ok: true, notify: false };
}

async function handleDisconnectEvent(
    storage: GameStorage,
    gameId: string,
    game: GameRecord,
    slot: number
): Promise<PlayerSlotEventResult> {
    if (!isSlotConnected(game, slot)) {
        return { ok: true, notify: false };
    }

    releaseSlotPresence(game, slot);
    const expected = bumpLastUpdateAt(game);
    try {
        await storage.saveGame(game, expected);
    } catch (error) {
        if (error instanceof VersionConflictError) {
            const fresh = await storage.getGame(gameId);
            if (!fresh) return { ok: true, notify: false };
            if (!isSlotConnected(fresh, slot)) return { ok: true, notify: false };
            releaseSlotPresence(fresh, slot);
            await storage.saveGame(fresh, bumpLastUpdateAt(fresh));
            return { ok: true, notify: true, game: fresh };
        }
        return { ok: false, error };
    }
    return { ok: true, notify: true, game };
}
