export function winnerSeatIndex(input: {
    status: string;
    winnerSlotIndex: number | null;
    noWinner: boolean;
}): number | null {
    if (input.status !== 'COMPLETED' || input.noWinner) return null;
    return input.winnerSlotIndex;
}

export function nextFocusedSlot(input: {
    previousStatus: string | null;
    status: string;
    winnerSlotIndex: number | null;
    noWinner: boolean;
    focusedSlot: number | null;
    boards: { slotIndex: number; status: string }[];
}): number | null {
    const enteringCompleted =
        input.previousStatus !== 'COMPLETED' && input.status === 'COMPLETED';
    if (enteringCompleted && !input.noWinner && input.winnerSlotIndex != null) {
        return input.winnerSlotIndex;
    }
    if (input.focusedSlot !== null) return input.focusedSlot;
    const pending = input.boards.find(b => b.status === 'waiting_score');
    return pending?.slotIndex ?? input.boards[0]?.slotIndex ?? null;
}
