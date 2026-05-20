export type MapDirection = 'n' | 's' | 'e' | 'w';

const WORD_TO_DIR: Record<string, MapDirection> = {
    north: 'n',
    n: 'n',
    south: 's',
    s: 's',
    east: 'e',
    e: 'e',
    west: 'w',
    w: 'w',
    northern: 'n',
    southern: 's',
    eastern: 'e',
    western: 'w'
};

const CARDINAL_WORD =
    /\b(north|south|east|west|northern|southern|eastern|western)\b|\b([nsew])\b(?=\s+(?:door|corridor|hall|passage|room|wall|exit|into))/gi;

/** Parse the first standalone cardinal direction (not northwest/southeast compounds). */
export function parseMapDirection(text: string): MapDirection | undefined {
    const re = new RegExp(CARDINAL_WORD.source, CARDINAL_WORD.flags);
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
        const word = (m[1] ?? m[2] ?? '').toLowerCase();
        const dir = WORD_TO_DIR[word];
        if (dir) return dir;
    }
    return undefined;
}

interface DirectionHit {
    index: number;
    weight: number;
    dir: MapDirection;
}

function wordToDir(word: string): MapDirection | undefined {
    return WORD_TO_DIR[word.toLowerCase()];
}

function collectDirectionHits(text: string, pattern: RegExp, weight: number): DirectionHit[] {
    const hits: DirectionHit[] = [];
    const re = new RegExp(pattern.source, pattern.flags);
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
        const raw = m[1] ?? m[2] ?? '';
        const dir = wordToDir(raw);
        if (dir) hits.push({ index: m.index, weight, dir });
    }
    return hits;
}

const EXIT_DIR_PATTERN =
    /\b(?:exit|leave|pass|step|go|head|walk|enter)\s+(?:through\s+)?(?:the\s+)?(?:\w+\s+)?door\s+(?:to\s+the\s+|on the\s+)?(north|south|east|west|northern|southern|eastern|western)\b/gi;

const THROUGH_DIR_DOOR_PATTERN =
    /\bthrough\s+the\s+(north|south|east|west|northern|southern|eastern|western)\s+door\b/gi;

const DIR_DOOR_PATTERN =
    /\b(north|south|east|west|northern|southern|eastern|western)\s+door\b/gi;

const TRAVEL_DIR_PATTERN =
    /\b(?:head(?:ed|ing)?|walk(?:ed|ing)?|mov(?:e|ed|ing)|proceed(?:ed|ing)?|travel(?:ed|ing)?|go(?:ne|ing)?|went|advance(?:d|s)?|press(?:ed|ing)?|continu(?:e|ed|ing)|back(?:ing|ed)?|descend(?:ed|ing)?|climb(?:ed|ing)?)\s+(?:\d+\s*(?:ft|feet)\s+)?(north|south|east|west|northern|southern|eastern|western)(?:\s+(?:down|along|through|into)\s+(?:the\s+)?(?:\w+\s+)?(?:corridor|passage|hall|tunnel))?/gi;

/**
 * Best-effort travel direction from narrative: door/exit phrases beat generic
 * cardinals; later mentions beat earlier ones when weights tie.
 */
export function inferTravelDirection(text: string): MapDirection | undefined {
    const hits: DirectionHit[] = [
        ...collectDirectionHits(text, EXIT_DIR_PATTERN, 10),
        ...collectDirectionHits(text, THROUGH_DIR_DOOR_PATTERN, 10),
        ...collectDirectionHits(text, DIR_DOOR_PATTERN, 9),
        ...collectDirectionHits(text, TRAVEL_DIR_PATTERN, 8)
    ];

    if (hits.length === 0) {
        const fallback = parseMapDirection(text);
        return fallback;
    }

    hits.sort((a, b) => b.weight - a.weight || b.index - a.index);
    return hits[0]!.dir;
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
