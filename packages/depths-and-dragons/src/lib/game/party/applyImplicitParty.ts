import type { ChatMessage, GameRecord } from '../types';
import { appendChatMessage } from '../chat/chatTail';
import { foldThreadSummariesOnRegroup } from '../event/compressedLog';
import { ensureGameParty } from './partyMigration';
import {
    activeThreadIdForSlot,
    getGroupForSlot,
    groupLabel,
    mergeAllGroups,
    validatePartyLayout
} from './partyLayout';
import {
    inferPartyRegroupFromMessages,
    inferPartySplitFromMessages,
    layoutFromPartition,
    partitionDiffersFromGroup,
    type InferredPartySplit
} from './partyLayoutFromText';
import { shareExplorationOnPartyRegroup } from '../sheet/sheetUpdates';

function occupiedSlots(game: GameRecord): number[] {
    return Object.keys(game.dnd.sheets)
        .map((k) => parseInt(k, 10))
        .filter((n) => !Number.isNaN(n));
}

export interface ImplicitPartyResult {
    changed: boolean;
    regrouped: boolean;
    split: InferredPartySplit | null;
    /** Per-thread DM work after a split (clause text as action for that group) */
    followUpTurns: { threadId: string; messages: ChatMessage[] }[];
}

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

    const empty: ImplicitPartyResult = {
        changed: false,
        regrouped: false,
        split: null,
        followUpTurns: []
    };

    if (inferPartyRegroupFromMessages(texts, game.dnd.party!)) {
        if (game.dnd.party!.groups.length > 1) {
            game.dnd.log = foldThreadSummariesOnRegroup(game.dnd.log);
            game.dnd.party = mergeAllGroups(game.dnd.party!, occupiedSlots(game));
            validatePartyLayout(game.dnd.party, occupiedSlots(game));
            const threadId = game.dnd.party.groups[0]!.threadId;
            appendSystemLine(
                game,
                threadId,
                'The party regroups at the rendezvous.'
            );
            shareExplorationOnPartyRegroup(game);
            for (const m of userBatch) {
                m.threadId = threadId;
            }
            return { ...empty, changed: true, regrouped: true };
        }
        return empty;
    }

    const initiatorSlot =
        typeof authorSlot === 'number'
            ? authorSlot
            : (userBatch[0]?.authorSlot as number);
    const group = getGroupForSlot(game.dnd.party!, initiatorSlot);
    if (!group || group.memberSlots.length < 2) return empty;

    const inferred = inferPartySplitFromMessages(
        texts,
        game.dnd.sheets,
        group.memberSlots,
        typeof authorSlot === 'number' ? authorSlot : undefined
    );
    if (!inferred || !partitionDiffersFromGroup(group.memberSlots, inferred.groups)) {
        return empty;
    }

    game.dnd.party = layoutFromPartition(occupiedSlots(game), inferred.groups);
    validatePartyLayout(game.dnd.party, occupiedSlots(game));

    const followUpTurns: ImplicitPartyResult['followUpTurns'] = [];
    for (const g of game.dnd.party.groups) {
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
            clauseParts.length > 0
                ? clauseParts.join(' ')
                : texts.join(' ');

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

    return {
        changed: true,
        regrouped: false,
        split: inferred,
        followUpTurns
    };
}
