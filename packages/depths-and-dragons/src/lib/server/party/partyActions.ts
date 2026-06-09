import type { ChatMessage, GameRecord } from '@dnd/game-core/types';
import { appendChatMessage } from '@dnd/game-core/chat/chatTail';
import { ensureGameParty } from '@dnd/game-core/party/partyMigration';
import {
    activeThreadIdForSlot,
    groupLabel,
    mergeAllGroups,
    mergeGroups,
    PartyLayoutError,
    splitGroup,
    validatePartyLayout
} from '@dnd/game-core/party/partyLayout';
import { characterLabelForSlot } from '@dnd/game-core/character/helpers/characterLabel';
import { foldThreadSummariesOnRegroup } from '@dnd/game-core/event/compressedLog';
import { shareExplorationOnPartyRegroup } from '@dnd/game-core/party/partyRegroup';

function occupiedSlots(game: GameRecord): number[] {
    return Object.keys(game.dnd.sheets)
        .map((k) => parseInt(k, 10))
        .filter((n) => !Number.isNaN(n));
}

function appendPartySystemMessage(game: GameRecord, threadId: string, text: string): ChatMessage {
    const msg: ChatMessage = {
        id: crypto.randomUUID(),
        t: Date.now(),
        authorSlot: 'DM',
        kind: 'system',
        threadId,
        text
    };
    appendChatMessage(game.dnd, msg);
    return msg;
}

function runPartyMutation(game: GameRecord, mutate: () => void): void {
    ensureGameParty(game);
    mutate();
    validatePartyLayout(game.dnd.party!, occupiedSlots(game));
}

function splitMessageText(game: GameRecord, playerSlot: number, takeSlots: number[]): string {
    const initiator = characterLabelForSlot(game.dnd.sheets, playerSlot);
    const others = takeSlots.filter((s) => s !== playerSlot);
    const names =
        others.length === 0
            ? initiator
            : `${initiator} with ${others.map((s) => characterLabelForSlot(game.dnd.sheets, s)).join(', ')}`;
    return `${names} split off from the party.`;
}

export function applyPartySplit(
    game: GameRecord,
    playerSlot: number,
    takeSlots: number[]
): ChatMessage {
    runPartyMutation(game, () => {
        game.dnd.party = splitGroup(game.dnd.party!, playerSlot, takeSlots);
    });
    const threadId = activeThreadIdForSlot(game.dnd.party!, playerSlot);
    return appendPartySystemMessage(game, threadId, splitMessageText(game, playerSlot, takeSlots));
}

export function applyPartyMerge(
    game: GameRecord,
    playerSlot: number,
    withGroupId: string
): ChatMessage {
    const before = game.dnd.party!;
    const target = before.groups.find((g) => g.id === withGroupId);
    const source = before.groups.find((g) => g.memberSlots.includes(playerSlot));
    if (!target || !source) throw new PartyLayoutError('Invalid merge groups');

    runPartyMutation(game, () => {
        game.dnd.party = mergeGroups(before, playerSlot, withGroupId);
        shareExplorationOnPartyRegroup(game);
    });

    const threadId = activeThreadIdForSlot(game.dnd.party!, playerSlot);
    const text = `${groupLabel(source, game.dnd.sheets)} joins ${groupLabel(target, game.dnd.sheets)}.`;
    return appendPartySystemMessage(game, threadId, text);
}

export function applyPartyMergeAll(game: GameRecord): ChatMessage {
    runPartyMutation(game, () => {
        game.dnd.log = foldThreadSummariesOnRegroup(game.dnd.log);
        game.dnd.party = mergeAllGroups(game.dnd.party!, occupiedSlots(game));
        shareExplorationOnPartyRegroup(game);
    });
    const threadId = game.dnd.party!.groups[0]!.threadId;
    return appendPartySystemMessage(game, threadId, 'The party regroups.');
}
