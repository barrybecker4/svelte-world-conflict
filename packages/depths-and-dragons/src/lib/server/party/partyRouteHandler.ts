import type { ChatMessage, GameRecord } from '@dnd/game-core/types';
import { PartyLayoutError } from '@dnd/game-core/party/partyLayout';
import { requireSlotClaimAuth } from '../auth/gameActionAuth';
import type { GameStorage } from '../storage/GameStorage';
import { VersionConflictError } from '../storage/GameStorage';
import { WebSocketNotifications, type NotifyEnv } from '../websocket/WebSocketNotifier';

export type PartyActionRequest = {
    playerSlot?: number;
    claimId?: string;
};

export type PartyActionResult =
    | { ok: true; game: GameRecord; systemMessage: ChatMessage }
    | { ok: false; status: number; error: string };

export async function executePartyAction(
    storage: GameStorage,
    game: GameRecord,
    request: PartyActionRequest,
    apply: (game: GameRecord) => ChatMessage,
    notifyEnv: NotifyEnv | undefined,
    auth: { requireHost?: boolean } = {}
): Promise<PartyActionResult> {
    const authResult = requireSlotClaimAuth(game, request.playerSlot, request.claimId, {
        requireConnected: true,
        requireHost: auth.requireHost
    });
    if (!authResult.ok) {
        return { ok: false, status: authResult.status, error: authResult.error };
    }

    try {
        let systemMessage!: ChatMessage;
        const saved = await storage.saveGameWithRetry(game.gameId, (g) => {
            systemMessage = apply(g);
        });
        await WebSocketNotifications.gameUpdate(saved, notifyEnv);
        return { ok: true, game: saved, systemMessage };
    } catch (error) {
        if (error instanceof PartyLayoutError) {
            return { ok: false, status: 400, error: error.message };
        }
        if (error instanceof VersionConflictError) {
            return { ok: false, status: 409, error: error.message };
        }
        throw error;
    }
}
