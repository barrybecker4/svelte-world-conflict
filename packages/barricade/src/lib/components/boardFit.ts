/** 11 columns by 14 rows. Gap and pad stay fixed so wall seams do not move relative to a cell. */
export const BOARD_COLS = 11;
export const BOARD_ROWS = 14;
export const BOARD_GAP = 2;
export const BOARD_PAD = 8;
/** 1px border on each side of the board frame. */
export const BOARD_FRAME = 2;

/**
 * Largest integer cell that keeps every square inside the stage.
 * Width and height are the stage's content box in CSS pixels.
 */
export function fitCellSize(width: number, height: number): number {
    const byWidth = (width - BOARD_FRAME - BOARD_PAD * 2 - BOARD_GAP * (BOARD_COLS - 1)) / BOARD_COLS;
    const byHeight = (height - BOARD_FRAME - BOARD_PAD * 2 - BOARD_GAP * (BOARD_ROWS - 1)) / BOARD_ROWS;
    const size = Math.min(byWidth, byHeight);
    if (!Number.isFinite(size)) return 8;
    return Math.max(8, Math.floor(size));
}
