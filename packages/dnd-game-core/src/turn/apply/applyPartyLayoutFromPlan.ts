import type { ChatMessage, GameRecord } from '../../types';
import { appendChatMessage } from '../../chat/chatTail';
import { ensureGameParty } from '../../party/partyMigration';
import { getGroupForSlot, groupLabel, validatePartyLayout } from '../../party/partyLayout';
import {
    layoutFromPartition,
    partitionDiffersFromGroup,
    splitPlanHasDistinctGroupTasks,
    splitPlanHasGeographicDivergence,
    splitPlanIsPerPcCooperativeCombat,
    splitPlanIsSoloTaskWithWaitingAllies
} from '../../party/partyLayoutFromText';
import { applyPartyRegroup, occupiedSlots } from '../../party/partyRegroup';
import { isMovementNone } from '../plan/playerBeatPlan';
import type { PlayerBeatPlan, PartyLayoutIntent } from '../plan/playerBeatPlan';

export interface BeatPlanPartyResult {
    changed: boolean;
    regrouped: boolean;
    split: { groups: number[][] } | null;
    followUpTurns: { threadId: string; messages: ChatMessage[] }[];
}

const emptyPartyResult = (): BeatPlanPartyResult => ({
    changed: false,
    regrouped: false,
    split: null,
    followUpTurns: []
});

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

function slotIdsToNumbers(sheetIds: string[]): number[] {
    return sheetIds
        .map((id) => Number.parseInt(id, 10))
        .filter((n) => !Number.isNaN(n));
}

function splitPlanIsComplete(split: NonNullable<PartyLayoutIntent['split']>): boolean {
    return split.groups.every((g) => Boolean(g.actionText?.trim()));
}

function actionAuthorSlots(userBatch: ChatMessage[]): number[] {
    return [
        ...new Set(
            userBatch
                .filter((m) => typeof m.authorSlot === 'number' && m.kind === 'action')
                .map((m) => m.authorSlot as number)
        )
    ];
}

function partySplitGuardReason(
    userBatch: ChatMessage[],
    game: GameRecord,
    split: NonNullable<PartyLayoutIntent['split']>,
    initiatorSlot: number
): string | null {
    const authors = actionAuthorSlots(userBatch);

    if (
        authors.length >= 2 &&
        splitPlanIsPerPcCooperativeCombat(split, game.dnd.sheets)
    ) {
        return 'cooperative_combat';
    }

    if (authors.length !== 1 || authors[0] !== initiatorSlot) return null;

    const group = getGroupForSlot(game.dnd.party!, initiatorSlot);
    if (!group || group.memberSlots.length < 2) return null;

    if (splitPlanIsSoloTaskWithWaitingAllies(split, game.dnd.sheets)) {
        return 'solo_with_waiting_allies';
    }

    if (
        splitPlanHasDistinctGroupTasks(split, game.dnd.sheets) &&
        !splitPlanHasGeographicDivergence(split, game.dnd.sheets)
    ) {
        return 'single_actor_distinct_tasks';
    }

    return null;
}

function splitPlanCoversGroup(
    split: NonNullable<PartyLayoutIntent['split']>,
    memberSlots: number[]
): boolean {
    const planned = split.groups
        .flatMap((g) => slotIdsToNumbers(g.sheetIds))
        .sort((a, b) => a - b);
    const current = [...memberSlots].sort((a, b) => a - b);
    if (planned.length !== current.length) return false;
    return planned.every((slot, i) => slot === current[i]);
}

function buildSplitFollowUpTurns(
    game: GameRecord,
    groups: number[][],
    actionBySlot: Map<number, string>,
    userBatch: ChatMessage[]
): BeatPlanPartyResult['followUpTurns'] {
    const followUpTurns: BeatPlanPartyResult['followUpTurns'] = [];
    const partyGroups = game.dnd.party!.groups;
    const sizes = partyGroups.map((g) => g.memberSlots.length);
    const maxSize = Math.max(...sizes);
    const allSameSize = sizes.every((s) => s === maxSize);

    for (const g of partyGroups) {
        const label = groupLabel(g, game.dnd.sheets);
        if (allSameSize || g.memberSlots.length < maxSize) {
            appendSystemLine(game, g.threadId, `${label} split off to act separately.`);
        }

        const clauseParts = [
            ...new Set(
                g.memberSlots
                    .map((slot) => actionBySlot.get(slot))
                    .filter(Boolean) as string[]
            )
        ];
        const fallback = userBatch.map((m) => m.text).join(' ');
        const actionText = clauseParts.length > 0 ? clauseParts.join(' ') : fallback;

        const synthetic: ChatMessage = {
            id: crypto.randomUUID(),
            t: Date.now(),
            authorSlot: g.memberSlots[0]!,
            kind: 'action',
            text: actionText,
            threadId: g.threadId,
            internal: true
        };
        followUpTurns.push({ threadId: g.threadId, messages: [synthetic] });

        for (const m of userBatch) {
            if (typeof m.authorSlot === 'number' && g.memberSlots.includes(m.authorSlot)) {
                m.threadId = g.threadId;
            }
        }
    }

    return followUpTurns;
}

export function applyPartyLayoutFromPlan(
    game: GameRecord,
    plan: PlayerBeatPlan,
    userBatch: ChatMessage[]
): BeatPlanPartyResult {
    ensureGameParty(game);
    const layout = plan.partyLayout;

    if (layout?.regroup === true && game.dnd.party && game.dnd.party.groups.length > 1) {
        const now = Date.now();
        if (applyPartyRegroup(game, now, 'The party regroups at the rendezvous.')) {
            const threadId = game.dnd.party!.groups[0]!.threadId;
            for (const m of userBatch) {
                m.threadId = threadId;
            }
            return { ...emptyPartyResult(), changed: true, regrouped: true };
        }
        return emptyPartyResult();
    }

    if (!layout) return emptyPartyResult();

    const split = layout.split;
    if (!split || split.groups.length < 2) return emptyPartyResult();

    const beatPlanDoorSkill =
        isMovementNone(plan.movement) &&
        ((plan.doorStates?.length ?? 0) > 0 ||
            plan.rolls.some((r) => r.kind === 'check'));
    if (beatPlanDoorSkill || splitPlanIsSoloTaskWithWaitingAllies(split, game.dnd.sheets)) {
        return emptyPartyResult();
    }

    const authorSlot = userBatch.find((m) => typeof m.authorSlot === 'number')?.authorSlot as
        | number
        | undefined;
    const initiatorSlot =
        typeof authorSlot === 'number' ? authorSlot : userBatch[0]?.authorSlot;
    if (typeof initiatorSlot !== 'number') return emptyPartyResult();

    const group = getGroupForSlot(game.dnd.party!, initiatorSlot);
    if (!group || group.memberSlots.length < 2) return emptyPartyResult();

    if (
        !splitPlanIsComplete(split) ||
        !splitPlanCoversGroup(split, group.memberSlots) ||
        !splitPlanHasDistinctGroupTasks(split, game.dnd.sheets) ||
        partySplitGuardReason(userBatch, game, split, initiatorSlot) != null
    ) {
        return emptyPartyResult();
    }

    const groups = split.groups.map((g) => slotIdsToNumbers(g.sheetIds)).filter((g) => g.length > 0);
    if (groups.length < 2) return emptyPartyResult();

    if (!partitionDiffersFromGroup(group.memberSlots, groups)) {
        return emptyPartyResult();
    }

    const actionBySlot = new Map<number, string>();
    for (const g of split.groups) {
        const text = g.actionText?.trim();
        if (!text) continue;
        for (const id of g.sheetIds) {
            const slot = Number.parseInt(id, 10);
            if (!Number.isNaN(slot)) actionBySlot.set(slot, text);
        }
    }

    const newLayout = layoutFromPartition(occupiedSlots(game), groups);
    game.dnd.party = newLayout;
    validatePartyLayout(newLayout, occupiedSlots(game));

    const followUpTurns = buildSplitFollowUpTurns(game, groups, actionBySlot, userBatch);

    return {
        changed: true,
        regrouped: false,
        split: { groups },
        followUpTurns
    };
}
