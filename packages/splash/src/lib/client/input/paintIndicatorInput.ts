/**
 * Dedupes paint-indicator cell updates for the local stroke lifecycle.
 * `null` means the indicator is inactive (pointer up / cancel).
 */
export function createPaintIndicatorEmitter(
    onPaintIndicator?: (cell: number | null) => void
) {
    let lastCell: number | null = null;

    return {
        set(cell: number | null): void {
            if (!onPaintIndicator) return;
            if (cell === lastCell) return;
            lastCell = cell;
            onPaintIndicator(cell);
        },

        get lastCell(): number | null {
            return lastCell;
        }
    };
}

export type PaintIndicatorEmitter = ReturnType<typeof createPaintIndicatorEmitter>;
