export type CellPos = { row: number; col: number };

export type CellDigitTracker = {
    getSelected(): CellPos | null;
    select(row: number, col: number): void;
    clear(): void;
    onCellPointerDown(row: number, col: number, pointerId: number, t: number): void;
    onCellPointerUp(row: number, col: number, pointerId: number, t: number): void;
    onNumpadPointerDown(pointerId: number, t: number): void;
    digitTarget(t: number): CellPos | null;
    onDigitApplied(): void;
};

/**
 * iPad Safari sometimes splits one finger tap: pointerdown hits a grid cell
 * (often in the bottom band, near the numpad) and the compatibility click
 * hits the number button. Selecting on pointerdown then writing on click
 * puts the digit in the grazed cell instead of the one the player selected.
 *
 * Digits use the cell that was selected before a cell-originating gesture.
 * A completed cell tap followed by a later numpad pointerdown (new finger)
 * still fills the newly selected cell.
 */
export function createCellDigitTracker(options?: { ghostClickMs?: number }): CellDigitTracker {
    const ghostClickMs = options?.ghostClickMs ?? 250;

    let selected: CellPos | null = null;
    let gesture: {
        pointerId: number;
        downTarget: 'cell' | 'numpad';
        selectionAtDown: CellPos | null;
        upAt: number | null;
    } | null = null;

    return {
        getSelected() {
            return selected;
        },

        select(row: number, col: number) {
            selected = { row, col };
        },

        clear() {
            selected = null;
            gesture = null;
        },

        onCellPointerDown(_row: number, _col: number, pointerId: number, _t: number) {
            gesture = {
                pointerId,
                downTarget: 'cell',
                selectionAtDown: selected,
                upAt: null
            };
        },

        onCellPointerUp(row: number, col: number, pointerId: number, t: number) {
            if (gesture && gesture.pointerId === pointerId) {
                gesture.upAt = t;
                if (gesture.downTarget === 'cell') {
                    selected = { row, col };
                }
                return;
            }
            selected = { row, col };
        },

        onNumpadPointerDown(pointerId: number, _t: number) {
            if (gesture && gesture.pointerId === pointerId) {
                return;
            }
            gesture = {
                pointerId,
                downTarget: 'numpad',
                selectionAtDown: selected,
                upAt: null
            };
        },

        digitTarget(t: number) {
            if (!gesture) return selected;

            if (gesture.downTarget === 'numpad') {
                return selected;
            }

            if (gesture.upAt != null && t - gesture.upAt > ghostClickMs) {
                return null;
            }

            return gesture.selectionAtDown;
        },

        onDigitApplied() {
            if (gesture?.downTarget === 'cell') {
                const restore = gesture.selectionAtDown;
                if (restore) selected = restore;
            }
            gesture = null;
        }
    };
}

export function isTouchLikePointer(e: Pick<PointerEvent, 'pointerType' | 'button'>): boolean {
    return e.pointerType !== 'mouse' && e.button === 0;
}
