export type MapDirection = 'n' | 's' | 'e' | 'w';

/** Cardinal from location label prefix (e.g. "East Hall", "North Passage"). */
export function inferDirectionFromLabel(label: string): MapDirection | undefined {
    const first = label.trim().split(/\s+/)[0]?.toLowerCase() ?? '';
    if (first === 'north' || first === 'northern') return 'n';
    if (first === 'south' || first === 'southern') return 's';
    if (first === 'east' || first === 'eastern') return 'e';
    if (first === 'west' || first === 'western') return 'w';
    return undefined;
}

export function resolveDiscoverConnectDirection(entry: {
    label?: string;
    connectDirection?: MapDirection;
}): MapDirection | undefined {
    const labelDir = entry.label ? inferDirectionFromLabel(entry.label) : undefined;
    if (entry.connectDirection) return entry.connectDirection;
    return labelDir;
}

/** Index into grid SIDE_OFFSETS (n=0, s=1, e=2, w=3). */
export function gridSideIndex(dir: MapDirection): number {
    return { n: 0, s: 1, e: 2, w: 3 }[dir];
}

export function graphOffset(dir: MapDirection, step: number): { dx: number; dy: number } {
    switch (dir) {
        case 'n':
            return { dx: 0, dy: -step };
        case 's':
            return { dx: 0, dy: step };
        case 'e':
            return { dx: step, dy: 0 };
        case 'w':
            return { dx: -step, dy: 0 };
    }
}

/** Cardinal from graph layout coords (north = decreasing y). */
export function inferConnectDirectionFromCoords(
    from: { x: number; y: number },
    to: { x: number; y: number }
): MapDirection | undefined {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    if (Math.abs(dx) < 0.05 && Math.abs(dy) < 0.05) return undefined;
    if (Math.abs(dx) >= Math.abs(dy)) return dx > 0 ? 'e' : 'w';
    return dy > 0 ? 's' : 'n';
}

export function connectionKey(a: string, b: string): string {
    return a < b ? `${a}|${b}` : `${b}|${a}`;
}
