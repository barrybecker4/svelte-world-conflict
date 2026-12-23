import { IDLE, SELECT_SOURCE, ADJUST_SOLDIERS, SELECT_TARGET, BUILD } from '#lib/game/mechanics/moveConstants.js';

/**
 * Slot shown as "acting" in the side panel: prefer replay banner / in-progress
 * replay over the authoritative currentPlayerSlot so status text matches the
 * roster highlight during AI/other-player move replay.
 */
export function resolveActingPlayerSlot(
    currentPlayerSlot: number,
    replayPlayerSlot: number | null | undefined,
    replayingPlayerSlot: number | null | undefined
): number {
    if (replayPlayerSlot != null) return replayPlayerSlot;
    if (replayingPlayerSlot != null) return replayingPlayerSlot;
    return currentPlayerSlot;
}

export function getSidePanelInstructionText(options: {
    actingPlayerName: string | null | undefined;
    actingPlayerSlot: number;
    localPlayerSlot: number;
    moveMode: string;
}): string {
    const { actingPlayerName, actingPlayerSlot, localPlayerSlot, moveMode } = options;

    if (actingPlayerSlot !== localPlayerSlot && actingPlayerName) {
        return `${actingPlayerName} is taking their turn.`;
    }

    switch (moveMode) {
        case SELECT_SOURCE:
            return 'Click on a region to move or attack with its army.';
        case ADJUST_SOLDIERS:
            return 'Click on this region again to choose how many to move.\nClick on a target region to move the army.';
        case SELECT_TARGET:
            return 'Click on a target region to move the army.';
        case BUILD:
            return 'Click on a temple to buy soldiers or upgrades.';
        case IDLE:
        default:
            return 'Click on a region to move or attack with its army.\nClick on a temple to buy soldiers or upgrades.';
    }
}
