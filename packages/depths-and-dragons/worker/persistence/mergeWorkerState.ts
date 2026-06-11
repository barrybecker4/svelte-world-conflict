import type { ChatMessage, GameRecord } from '@dnd/game-core/types';
import { mergePendingImagesByThread } from '@dnd/game-core/sceneImage/state';

/** Union chat messages by id; prefer local copy when ids collide. */
export function mergeChatTails(fresh: ChatMessage[], local: ChatMessage[]): ChatMessage[] {
    const byId = new Map<string, ChatMessage>();
    for (const m of fresh) byId.set(m.id, m);
    for (const m of local) byId.set(m.id, m);
    return [...byId.values()].sort((a, b) => a.t - b.t);
}

/** Apply worker-owned session state onto a freshly loaded record after VERSION_CONFLICT. */
export function mergeWorkerStateIntoGame(fresh: GameRecord, local: GameRecord): GameRecord {
    return {
        ...fresh,
        players: local.players,
        slotClaims: local.slotClaims ?? fresh.slotClaims,
        connectedSlots: local.connectedSlots ?? fresh.connectedSlots,
        connectedAt: local.connectedAt ?? fresh.connectedAt,
        dnd: {
            ...fresh.dnd,
            sheets: local.dnd.sheets,
            log: local.dnd.log,
            party: local.dnd.party ?? fresh.dnd.party,
            chatTail: mergeChatTails(fresh.dnd.chatTail, local.dnd.chatTail),
            explorationMap: local.dnd.explorationMap ?? fresh.dnd.explorationMap,
            campaignLevels: local.dnd.campaignLevels ?? fresh.dnd.campaignLevels,
            visualRegistry: local.dnd.visualRegistry ?? fresh.dnd.visualRegistry,
            locationSceneNotes:
                local.dnd.locationSceneNotes ?? fresh.dnd.locationSceneNotes,
            pendingImagesByThread: mergePendingImagesByThread(fresh.dnd, local.dnd),
            pendingImage: undefined
        },
        lastUpdateAt: fresh.lastUpdateAt
    };
}
