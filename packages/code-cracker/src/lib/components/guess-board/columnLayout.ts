/** Layout constants matching GuessStack / PegRow / ScoreBadges base (md) sizes in rem. */
export const COLUMN_GAP_REM = 0.5;
export const COLUMN_PADDING_X_REM = 1; // .stack padding 0.5rem × 2
export const ROW_NUM_WIDTH_REM = 1.5;
export const ROW_GAP_REM = 0.5;
/** Horizontal padding + 1px border on every guess row (pending/cracked rows highlight in place). */
export const ROW_PAD_X_REM = 2 * 0.35 + 2 / 16;
export const PEG_SIZE_REM = 1.75;
/** Max peg diameter when fluid-filling a wide column (100px at 16px root). */
export const PEG_SIZE_MAX_REM = 6.25;
export const PEG_GAP_REM = 0.35;
export const BADGE_SIZE_REM = 1.5;
export const BADGE_GAP_REM = 0.35;
export const BADGES_GAP_REM = 0.35; // between black and white badge
/** Badge diameter as a fraction of peg size when fluid-filling a column. */
export const BADGE_TO_PEG_RATIO = 0.85;

/**
 * Fluid peg diameter (rem) for a column: fill available width, clamped between
 * floor and ceil so pegs grow on wide boards but never become huge.
 */
export function fluidPegSizeRem(
    containerWidthRem: number,
    positions: number,
    rowChromeRem: number,
    floorRem = PEG_SIZE_REM,
    ceilRem = PEG_SIZE_MAX_REM,
    badgeRatio = BADGE_TO_PEG_RATIO
): number {
    const denom = positions + 2 * badgeRatio;
    if (denom <= 0) return floorRem;
    const fluid = (containerWidthRem - rowChromeRem) / denom;
    return Math.min(ceilRem, Math.max(floorRem, fluid));
}

/** Fixed rem chrome beside fluid pegs/badges (row padding, num, row gaps, peg gaps, badge gap). */
export function rowChromeRem(positions: number): number {
    return (
        ROW_PAD_X_REM +
        ROW_NUM_WIDTH_REM +
        ROW_GAP_REM +
        Math.max(0, positions - 1) * PEG_GAP_REM +
        ROW_GAP_REM +
        BADGES_GAP_REM
    );
}

/**
 * Minimum column content width (rem) so one guess row fits without wrapping
 * at base peg/badge sizes: num + pegs + badges + gaps + row and stack padding.
 */
export function minColumnWidthRem(positions: number): number {
    const pegsWidth = positions * PEG_SIZE_REM + Math.max(0, positions - 1) * PEG_GAP_REM;
    const badgesWidth = BADGE_SIZE_REM * 2 + BADGES_GAP_REM;
    return (
        COLUMN_PADDING_X_REM +
        ROW_PAD_X_REM +
        ROW_NUM_WIDTH_REM +
        ROW_GAP_REM +
        pegsWidth +
        ROW_GAP_REM +
        badgesWidth
    );
}

/** Convert rem to CSS pixels using root font size (default 16). */
export function remToPx(rem: number, rootFontPx = 16): number {
    return rem * rootFontPx;
}

/**
 * Whether N equal columns fit in the container without forcing unreadably thin columns.
 * `gapPx` is the flex gap between columns; `rootFontPx` maps rem thresholds to pixels.
 */
export function canFitEqualColumns(
    containerWidthPx: number,
    columnCount: number,
    positions: number,
    gapPx = remToPx(COLUMN_GAP_REM),
    rootFontPx = 16
): boolean {
    if (columnCount <= 0) return true;
    if (containerWidthPx <= 0) return false;
    const minColPx = remToPx(minColumnWidthRem(positions), rootFontPx);
    const gaps = Math.max(0, columnCount - 1) * gapPx;
    return containerWidthPx >= columnCount * minColPx + gaps;
}
