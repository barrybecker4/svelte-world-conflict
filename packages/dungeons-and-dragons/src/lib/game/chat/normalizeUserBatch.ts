import type { ChatMessage, GameRecord } from '../types';
import { ensurePartyLayout } from '../party/partyMigration';
import { isSlotConnected } from '../player/slotClaims';

function presentSlotsForThread(game: GameRecord, threadId: string): number[] {
    ensurePartyLayout(game.dnd);
    const group = game.dnd.party!.groups.find((g) => g.threadId === threadId);
    if (group) return group.memberSlots;
    return Object.keys(game.dnd.sheets)
        .map((k) => parseInt(k, 10))
        .filter((n) => !Number.isNaN(n));
}

function seatedHumanSlots(game: GameRecord): Set<number> {
    return new Set(
        game.players.filter((p) => p.name.trim() && !p.isAI).map((p) => p.slotIndex)
    );
}

function messageScore(game: GameRecord, m: ChatMessage, slot: number): number {
    const sheet = game.dnd.sheets[String(slot)];
    const ownerMatches = sheet?.ownerSlot === slot ? 2 : 0;
    const connected = isSlotConnected(game, slot) ? 4 : 0;
    return connected + ownerMatches + m.t / 1e15;
}

/**
 * One player action per seated character per DM beat.
 * Drops orphan slots, wrong party threads, and duplicate reconnect noise.
 */
export function normalizeUserBatchForDmTurn(
    game: GameRecord,
    userBatch: ChatMessage[],
    threadId: string
): ChatMessage[] {
    ensurePartyLayout(game.dnd);
    const present = new Set(presentSlotsForThread(game, threadId));
    const seated = seatedHumanSlots(game);

    const eligible = userBatch.filter((m) => {
        if (typeof m.authorSlot !== 'number') return false;
        const slot = m.authorSlot;
        if (!seated.has(slot)) return false;
        if (!game.dnd.sheets[String(slot)]) return false;
        if (!present.has(slot)) return false;
        return true;
    });

    const bySlot = new Map<number, ChatMessage>();
    for (const m of eligible) {
        const slot = m.authorSlot as number;
        const prev = bySlot.get(slot);
        if (!prev || m.t >= prev.t) bySlot.set(slot, m);
    }

    const byCharacter = new Map<string, ChatMessage>();
    for (const m of bySlot.values()) {
        const slot = m.authorSlot as number;
        const sheet = game.dnd.sheets[String(slot)];
        const nameKey = sheet?.name.trim().toLowerCase();
        if (!nameKey) continue;
        const prev = byCharacter.get(nameKey);
        if (!prev || messageScore(game, m, slot) >= messageScore(game, prev, prev.authorSlot as number)) {
            byCharacter.set(nameKey, m);
        }
    }

    return [...byCharacter.values()].sort((a, b) => a.t - b.t);
}
