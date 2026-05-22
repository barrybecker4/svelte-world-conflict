import type { ChatMessage, GameRecord } from '../types';
import { appendChatMessage } from '../chat/chatTail';
import { ensureGameParty } from './partyMigration';
import {
    getGroupForSlot,
    groupLabel,
    validatePartyLayout
} from './partyLayout';
import {
    inferPartyRegroupFromMessages,
    inferPartySplitFromMessages,
    layoutFromPartition,
    partitionDiffersFromGroup,
    type InferredPartySplit
} from './partyLayoutFromText';
import { applyPartyRegroup, occupiedSlots } from './partyRegroup';

function appendSystemLine(game: GameRecord, threadId: string, text: string): void {
    appendChatMessage(game.dnd, {
        id: crypto.randomUUID(),
        t: Date.now(),
        authorSlot: 'DM',
        kind: 'system',
        threadId,
        text
    });
}

export interface ImplicitPartyResult {
    changed: boolean;
    regrouped: boolean;
    split: InferredPartySplit | null;
    /** Per-thread DM work after a split (clause text as action for that group) */
    followUpTurns: { threadId: string; messages: ChatMessage[] }[];
}

const emptyResult = (): ImplicitPartyResult => ({
    changed: false,
    regrouped: false,
    split: null,
    followUpTurns: []
});

function applyImplicitRegroup(
    game: GameRecord,
    userBatch: ChatMessage[]
): ImplicitPartyResult | null {
    if (!game.dnd.party || game.dnd.party.groups.length <= 1) return null;

    const now = Date.now();
    if (!applyPartyRegroup(game, now, 'The party regroups at the rendezvous.')) {
        return null;
    }

    const threadId = game.dnd.party!.groups[0]!.threadId;
    for (const m of userBatch) {
        m.threadId = threadId;
    }
    return { ...emptyResult(), changed: true, regrouped: true };
}

function buildSplitFollowUpTurns(
    game: GameRecord,
    inferred: InferredPartySplit,
    texts: string[],
    userBatch: ChatMessage[]
): ImplicitPartyResult['followUpTurns'] {
    const followUpTurns: ImplicitPartyResult['followUpTurns'] = [];

    for (const g of game.dnd.party!.groups) {
        const label = groupLabel(g, game.dnd.sheets);
        appendSystemLine(game, g.threadId, `${label} split off to act separately.`);

        const clauseParts = [
            ...new Set(
                g.memberSlots
                    .map((slot) => inferred.clauseBySlot.get(slot))
                    .filter(Boolean) as string[]
            )
        ];
        const actionText =
            clauseParts.length > 0 ? clauseParts.join(' ') : texts.join(' ');

        const synthetic: ChatMessage = {
            id: crypto.randomUUID(),
            t: Date.now(),
            authorSlot: g.memberSlots[0]!,
            kind: 'action',
            text: actionText,
            threadId: g.threadId
        };
        appendChatMessage(game.dnd, synthetic);
        followUpTurns.push({ threadId: g.threadId, messages: [synthetic] });

        for (const m of userBatch) {
            if (typeof m.authorSlot === 'number' && g.memberSlots.includes(m.authorSlot)) {
                m.threadId = g.threadId;
            }
        }
    }

    return followUpTurns;
}

/**
 * Apply regroup or split inferred from player messages before the DM narrates.
 */
export function applyImplicitPartyFromPlayerBatch(
    game: GameRecord,
    userBatch: ChatMessage[]
): ImplicitPartyResult {
    ensureGameParty(game);
    const texts = userBatch.map((m) => m.text);
    const authorSlot = userBatch.find((m) => typeof m.authorSlot === 'number')?.authorSlot as
        | number
        | undefined;

    if (inferPartyRegroupFromMessages(texts, game.dnd.party!)) {
        const regrouped = applyImplicitRegroup(game, userBatch);
        if (regrouped) return regrouped;
        return emptyResult();
    }

    const initiatorSlot =
        typeof authorSlot === 'number' ? authorSlot : userBatch[0]?.authorSlot;
    if (typeof initiatorSlot !== 'number') return emptyResult();

    const group = getGroupForSlot(game.dnd.party!, initiatorSlot);
    if (!group || group.memberSlots.length < 2) return emptyResult();

    const inferred = inferPartySplitFromMessages(
        texts,
        game.dnd.sheets,
        group.memberSlots,
        typeof authorSlot === 'number' ? authorSlot : undefined
    );
    if (!inferred || !partitionDiffersFromGroup(group.memberSlots, inferred.groups)) {
        return emptyResult();
    }

    game.dnd.party = layoutFromPartition(occupiedSlots(game), inferred.groups);
    validatePartyLayout(game.dnd.party, occupiedSlots(game));

    const followUpTurns = buildSplitFollowUpTurns(game, inferred, texts, userBatch);

    return {
        changed: true,
        regrouped: false,
        split: inferred,
        followUpTurns
    };
}
