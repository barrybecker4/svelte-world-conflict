import type { GameRecord } from '../types';
import {
    availablePlayerSlots,
    findSlotForClaim,
    getSlotClaim,
    isSlotConnected
} from './slotClaims';

export function claimablePlayerSlots(game: GameRecord): number[] {
    return game.players
        .filter((p) => p.name.trim() && !p.isAI)
        .map((p) => p.slotIndex)
        .sort((a, b) => a - b);
}

export function isClaimablePlayerSlot(game: GameRecord, slotIndex: number): boolean {
    return claimablePlayerSlots(game).includes(slotIndex);
}

export type RejoinResolution =
    | { type: 'ready'; slotIndex: number; claimId: string }
    | { type: 'pick'; availableSlots: number[]; claimId: string }
    | { type: 'full'; claimId: string };

export function resolveRejoinSession(
    game: GameRecord,
    savedSlotIndex: number | null | undefined,
    clientClaimId: string | null | undefined,
    newClaimId: string
): RejoinResolution {
    const claimId = clientClaimId?.trim() || newClaimId;

    const ownedSlot = findSlotForClaim(game, claimId);
    if (ownedSlot != null && isClaimablePlayerSlot(game, ownedSlot)) {
        return { type: 'ready', slotIndex: ownedSlot, claimId };
    }

    if (savedSlotIndex != null && isClaimablePlayerSlot(game, savedSlotIndex)) {
        const savedClaimMatches = getSlotClaim(game, savedSlotIndex) === claimId;
        if (!isSlotConnected(game, savedSlotIndex) || savedClaimMatches) {
            return { type: 'ready', slotIndex: savedSlotIndex, claimId };
        }
    }

    const open = availablePlayerSlots(game);
    if (open.length === 0) return { type: 'full', claimId };
    if (open.length === 1) return { type: 'ready', slotIndex: open[0]!, claimId };
    return { type: 'pick', availableSlots: open, claimId };
}

export function characterLabelForSlot(game: GameRecord, slotIndex: number): string {
    const p = game.players.find((x) => x.slotIndex === slotIndex);
    if (!p?.name.trim()) return 'Empty';
    const setup = game.playerSetups?.[String(slotIndex)];
    if (setup) {
        return `${p.name} · ${setup.race} ${setup.charClass} (${setup.gender})`;
    }
    const sheet = game.dnd.sheets[String(slotIndex)];
    if (sheet) {
        return `${p.name} · ${sheet.race} ${sheet.class}`;
    }
    return p.name;
}
