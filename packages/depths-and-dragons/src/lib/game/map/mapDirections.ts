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

const OPEN_DIR_DOOR_PATTERN =
    /\b(?:open(?:s|ed)?|push(?:es|ed)?\s+open|pull(?:s|ed)?\s+open)\s+(?:the\s+)?(north|south|east|west|northern|southern|eastern|western)\s+door\b/gi;

const TRAVEL_DIR_PATTERN =
    /\b(?:head(?:s|ed|ing)?|walk(?:s|ed|ing)?|mov(?:e|es|ed|ing)|proceed(?:s|ed|ing)?|travel(?:s|ed|ing)?|go(?:es|ne|ing)?|went|advance(?:d|s|ing)?|press(?:es|ed|ing)?|back(?:ing|ed)?|descend(?:s|ed|ing)?|climb(?:s|ed|ing)?)\s+(?:\d+\s*(?:ft|feet)\s+)?(north|south|east|west|northern|southern|eastern|western)(?:\s+(?:down|along|through|into)\s+(?:the\s+)?(?:\w+\s+)?(?:corridor|passage|hall|tunnel))?/gi;

const PASS_THROUGH_DIR_PATTERN =
    /\bpass(?:es|ed)?\s+through\s+(?:the\s+)?(north|south|east|west|northern|southern|eastern|western)(?:ern)?\s+(?:passage|corridor|hall|tunnel|door|archway)\b/gi;

export const PASS_THROUGH_MOVEMENT_PATTERN =
    /\b(?:go(?:es|ne|ing)?|head(?:s|ed|ing)?|walk(?:s|ed|ing)?|step(?:s|ped|ping)?|pass(?:es|ed|ing)?|enter(?:s|ed|ing)?)\s+through\b/i;

const TAKE_DIR_PASSAGE_PATTERN =
    /\btake(?:s)?\s+(?:the\s+)?(?:(?:hidden|secret|narrow|rough|winding)\s+)?(?:(?:\w+[-']?\w*\s+){0,3})?(north|south|east|west|northern|southern|eastern|western)\s+passage\b/gi;

const DIRECTIONAL_PASSAGE_PATTERN =
    /\b(north|south|east|west|northern|southern|eastern|western)\s+passage\b/gi;

const PASSAGE_IN_DIR_PATTERN =
    /\bpassage\s+in\s+the\s+(north|south|east|west|northern|southern|eastern|western)\b/gi;

const TUNNEL_DIR_PATTERN =
    /\b(?:down|along|into|through|head(?:s|ed|ing)?(?:\s+down|\s+along)?)\s+(?:the\s+)?(?:(?:\w+[-']?\w*\s+){0,5})?tunnel(?:\s+to\s+the\s+)?(north|south|east|west|northern|southern|eastern|western)\b/gi;

const TUNNEL_TO_DIR_PATTERN =
    /\btunnel\s+(?:to|leading)\s+the\s+(north|south|east|west|northern|southern|eastern|western)\b/gi;

const HEAD_THROUGH_PASSAGE_PATTERN =
    /\b(?:head|walk|go|proceed|move)(?:s|ed|ing)?\s+through\s+(?:the\s+)?(?:(?:\w+\s+){0,5})?passage\b/gi;

const EXPLORE_DIR_PATTERN =
    /\bexplore(?:s|d|ing)?(?:\s+(?:to\s+the|further|deeper|onward))?\s+(north|south|east|west|northern|southern|eastern|western)\b/gi;

const MOVEMENT_DIRECTION_HITS = [
    { pattern: EXIT_DIR_PATTERN, weight: 10 },
    { pattern: THROUGH_DIR_DOOR_PATTERN, weight: 10 },
    { pattern: OPEN_DIR_DOOR_PATTERN, weight: 10 },
    { pattern: PASS_THROUGH_DIR_PATTERN, weight: 10 },
    { pattern: TAKE_DIR_PASSAGE_PATTERN, weight: 10 },
    { pattern: PASSAGE_IN_DIR_PATTERN, weight: 10 },
    { pattern: TUNNEL_DIR_PATTERN, weight: 10 },
    { pattern: TUNNEL_TO_DIR_PATTERN, weight: 10 },
    { pattern: HEAD_THROUGH_PASSAGE_PATTERN, weight: 9 },
    { pattern: EXPLORE_DIR_PATTERN, weight: 9 },
    { pattern: TRAVEL_DIR_PATTERN, weight: 8 },
    { pattern: DIRECTIONAL_PASSAGE_PATTERN, weight: 7 }
] as const;

const MOVEMENT_VERB_PATTERN =
    /\b(?:enter(?:s|ed|ing)?|reach(?:ing|es|ed)?|arrive(?:s|d)?|step(?:s|ped)?\s+into|pass(?:es|ed)?\s+(?:into|through)|head(?:s|ed|ing)?\s+(?:into|to|up|down|back|through)|descend(?:s|ed|ing)?|climb(?:s|ed|ing)?(?:\s+up|\s+down)?|walk(?:s|ed|ing)?\s+(?:into|through)|emerge(?:s|d)?|cross(?:es|ed)?\s+into|venture(?:s|d)?|proceed(?:s|ed|ing)?|make(?:s)?\s+(?:(?:her|his|their|your|my|our)\s+)?way|make your way|push(?:es|ed)?\s+(?:into|through)|return(?:s|ed)?\s+to|back\s+to|retreat(?:s|ed)?|mov(?:e|es|ed|ing)|travel(?:s|ed|ing)?|go(?:es|ne|ing)?|went|advance(?:d|s|ing)?|press(?:es|ed|ing)|take(?:s)?\s+(?:the\s+)?(?:[\w'-]+\s+){0,5}?(?:passage|corridor|tunnel|path|doorway)|lead(?:s|ing)?\s+(?:\w+\s+)?to|explore(?:s|d|ing)?|up\s+the\s+stairs?|down\s+the\s+stairs?|down\s+the\s+tunnel)\b/i;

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
    /** Travel direction from narrative/player turns when the party moved */
    travelDirection?: MapDirection;
    hasMovement?: boolean;
}): MapDirection | undefined {
    const labelDir = entry.label ? inferDirectionFromLabel(entry.label) : undefined;
    const travelDir = entry.hasMovement ? entry.travelDirection : undefined;

    if (travelDir) return travelDir;

    if (entry.connectDirection) {
        return entry.connectDirection;
    }
    if (labelDir) return labelDir;
    return entry.travelDirection;
}

/** True when prose describes party travel, not ambient room description. */
function collectMovementDirectionHits(text: string): DirectionHit[] {
    const hits: DirectionHit[] = [];
    for (const { pattern, weight } of MOVEMENT_DIRECTION_HITS) {
        hits.push(...collectDirectionHits(text, pattern, weight));
    }
    return hits;
}

export function hasMovementLanguage(text: string): boolean {
    if (!text.trim()) return false;
    if (MOVEMENT_VERB_PATTERN.test(text)) return true;
    return collectMovementDirectionHits(text).length > 0;
}

function inferTravelDirectionFromSegment(text: string): MapDirection | undefined {
    const hits: DirectionHit[] = collectMovementDirectionHits(text);

    if (hits.length === 0) return undefined;

    hits.sort((a, b) => b.weight - a.weight || b.index - a.index);
    return hits[0]!.dir;
}

/**
 * Best-effort travel direction: player turns first, then narrative/events.
 * Door/exit phrases beat generic cardinals; later mentions beat earlier when weights tie.
 */
export function inferTravelDirection(text: string, playerTurns?: string): MapDirection | undefined {
    const fromPlayer = playerTurns?.trim()
        ? inferTravelDirectionFromSegment(playerTurns)
        : undefined;
    if (fromPlayer) return fromPlayer;
    return inferTravelDirectionFromSegment(text);
}

/** Ordered compass steps from compound player movement ("go south then west"). */
export function parseTravelDirectionSequence(text: string): MapDirection[] {
    if (!text.trim()) return [];
    const segments = text
        .split(/\s+then\s+|\s*,\s*(?=[^,]*\b(?:go|head|walk|move|explore|take|return|back|north|south|east|west)\b)/i)
        .map((s) => s.trim())
        .filter(Boolean);
    const dirs: MapDirection[] = [];
    for (const segment of segments.length > 0 ? segments : [text]) {
        if (!hasMovementLanguage(segment) && !parseMapDirection(segment)) continue;
        const dir = inferTravelDirectionFromSegment(segment) ?? parseMapDirection(segment);
        if (dir) dirs.push(dir);
    }
    return dirs;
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
