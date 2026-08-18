/**
 * Overflow spill direction at the brim row (pure geometry over occupancy).
 */

const OVERFLOW_SCAN_CELLS = 48;

export type OccupancyLookup = (i: number, j: number) => boolean;

/**
 * Spill toward the nearer outside of the local basin at the brim row.
 * Arena-center is wrong: a bowl on the left would send every drop left.
 */
export function overflowSpillDir(
    px: number,
    n: number,
    topGutterCells: number,
    gutterCells: number,
    isOccupied: OccupancyLookup
): number {
    const brimJ = n - topGutterCells - 1;
    if (brimJ < 0) return 0;
    const xi = Math.min(n - 1, Math.max(0, Math.floor(px * n)));
    const maxScan = OVERFLOW_SCAN_CELLS;

    if (isOccupied(xi, brimJ)) {
        let wallL = xi;
        let wallR = xi;
        while (wallL > 0 && isOccupied(wallL - 1, brimJ)) wallL--;
        while (wallR < n - 1 && isOccupied(wallR + 1, brimJ)) wallR++;
        if (wallL <= gutterCells) return -1;
        if (wallR >= n - 1 - gutterCells) return 1;
        let leftPartner = -1;
        let rightPartner = -1;
        for (let i = wallL - 1, d = 0; i >= 0 && d < maxScan; i--, d++) {
            if (isOccupied(i, brimJ)) {
                leftPartner = i;
                break;
            }
        }
        for (let i = wallR + 1, d = 0; i < n && d < maxScan; i++, d++) {
            if (isOccupied(i, brimJ)) {
                rightPartner = i;
                break;
            }
        }
        if (rightPartner >= 0 && leftPartner < 0) return -1;
        if (leftPartner >= 0 && rightPartner < 0) return 1;
        if (leftPartner >= 0 && rightPartner >= 0) {
            return xi < (leftPartner + rightPartner) / 2 ? -1 : 1;
        }
        return xi < (wallL + wallR) / 2 ? -1 : 1;
    }

    let leftRim = -1;
    let rightRim = -1;
    for (let i = xi - 1, d = 0; i >= 0 && d < maxScan; i--, d++) {
        if (isOccupied(i, brimJ)) {
            leftRim = i;
            break;
        }
    }
    for (let i = xi + 1, d = 0; i < n && d < maxScan; i++, d++) {
        if (isOccupied(i, brimJ)) {
            rightRim = i;
            break;
        }
    }
    if (leftRim >= 0 && rightRim >= 0) {
        return xi < (leftRim + rightRim) / 2 ? -1 : 1;
    }
    if (leftRim >= 0 && leftRim <= gutterCells) return -1;
    if (rightRim >= 0 && rightRim >= n - 1 - gutterCells) return 1;
    if (leftRim >= 0) return 1;
    if (rightRim >= 0) return -1;
    return 0;
}
