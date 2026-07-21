export function isCompleteAndCorrect(board: number[][], givens: number[][], solution: number[][]): boolean {
    const len = board.length;
    for (let r = 0; r < len; r++) {
        for (let c = 0; c < len; c++) {
            if (givens[r]![c]! !== 0) continue;
            const v = board[r]![c]!;
            if (v === 0 || v !== solution[r]![c]) return false;
        }
    }
    return true;
}

export function filledPercent(board: number[][], givens: number[][]): number {
    let total = 0;
    let filled = 0;
    const len = board.length;
    for (let r = 0; r < len; r++) {
        for (let c = 0; c < len; c++) {
            if (givens[r]![c]! !== 0) continue;
            total++;
            if (board[r]![c]! !== 0) filled++;
        }
    }
    if (total === 0) return 100;
    return Math.round((filled / total) * 100);
}

export function isGivenCell(givens: number[][], row: number, col: number): boolean {
    return givens[row]![col]! !== 0;
}

export interface PlayerContribution {
    slotIndex: number;
    cellCount: number;
    percent: number;
}

export function collaborativeContributions(
    board: number[][],
    givens: number[][],
    solution: number[][],
    enteredBySlot: number[][]
): PlayerContribution[] {
    const len = board.length;
    let total = 0;
    const counts = new Map<number, number>();

    for (let r = 0; r < len; r++) {
        for (let c = 0; c < len; c++) {
            if (givens[r]![c]! !== 0) continue;
            total++;
            const slot = enteredBySlot[r]![c]!;
            if (slot < 0) continue;
            if (board[r]![c]! !== solution[r]![c]) continue;
            counts.set(slot, (counts.get(slot) ?? 0) + 1);
        }
    }

    if (total === 0) return [];

    const contributions: PlayerContribution[] = [];
    for (const [slotIndex, cellCount] of counts) {
        contributions.push({
            slotIndex,
            cellCount,
            percent: Math.round((cellCount / total) * 100)
        });
    }

    return contributions.sort((a, b) => b.percent - a.percent || a.slotIndex - b.slotIndex);
}

/** Map contributions to a slot-keyed record for the wire/sidebar. */
export function contributionBySlotRecord(
    contributions: PlayerContribution[]
): Record<string, { percent: number; cellCount: number }> {
    const out: Record<string, { percent: number; cellCount: number }> = {};
    for (const c of contributions) {
        out[String(c.slotIndex)] = { percent: c.percent, cellCount: c.cellCount };
    }
    return out;
}
