import type { MapUpdate } from '../bookkeeping/bookkeeping';
import type { ExplorationMap } from '../types';
import {
    hasMovementLanguage,
    inferDirectionFromLabel,
    inferTravelDirection,
    type MapDirection
} from './mapDirections';
import { inferLandmarksFromText } from './mapLandmarks';
import { regionAppearanceForDiscover } from './mapRegionAppearance';
import type { MapRegionAppearance } from '../types';

const SKIP_LABELS = new Set([
    'party',
    'group',
    'adventurers',
    'heroes',
    'you',
    'darkness',
    'shadows',
    'combat',
    'battle',
    'scene',
    'area',
    'room',
    'hall',
    'corridor',
    'passage',
    'tunnel',
    'chamber',
    'cave',
    'cavern',
    'stairs',
    'landing',
    'door',
    'doors',
    'north',
    'south',
    'east',
    'west',
    'citadel',
    'dungeon',
    'fortress',
    'grove',
    'ravine'
]);

const ENTER_PATTERN =
    /\b(?:enter(?:s|ed|ing)?|reach(?:ing|es|ed)?|arrive(?:s|d)? at|step(?:s|ped)? into|pass(?:es|ed)? into|head(?:s|ed)? (?:into|down)|descend(?:s|ed)? (?:into|to)|climb(?:s|ged)? (?:into|up to)|walk(?:s|ed)? into|emerge(?:s|d)? in|find(?: yourselves)? in|come to|cross(?:es|ed)? into|venture(?:s|d)? into|explore(?:s|d)?|proceed(?:s|ed)? (?:into|to)|make your way (?:into|to)|push(?:es|ed)? (?:into|through)|open(?:s|ed)? (?:into|the))\s+(?:the\s+)?([A-Za-z][A-Za-z0-9\s''-]{2,50}?)(?=[.,!?;:\n]|$|\s+and\s|\s+where\s|\s+as\s|\s+with\s)/gi;

const NAMED_PLACE_PATTERN =
    /\b(?:the\s+)?([A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,4})\s+(room|hall|corridor|passage|tunnel|cavern|cave|chamber|antechamber|landing|stairs|stairwell|alcove|gallery|vault|crypt|cellar|grotto|antechamber|foyer|nave|sanctum)\b/g;

const RETURN_PATTERN =
    /\b(?:return(?:s|ed)? to|back to|retreat(?:s|ed)? to|head(?:s|ed)? back to|make your way back to)\s+(?:the\s+)?([A-Za-z][A-Za-z0-9\s''-]{2,50}?)(?=[.,!?;:\n]|$)/gi;

const COUNT_WORDS: Record<string, number> = {
    one: 1,
    a: 1,
    an: 1,
    two: 2,
    three: 3,
    four: 4,
    five: 5,
    six: 6,
    seven: 7,
    eight: 8
};

const CREATURE_PATTERN =
    /\b(\d+|one|two|three|four|five|six|seven|eight|a|an)\s+(kobolds?|goblins?|orcs?|skeletons?|zombies?|guards?|bandits?|giant\s+rats?|rats?|spiders?|bats?|wolves?|cultists?|gnolls?|hobgoblins?|bugbears?)\b/gi;

const DIR_LABEL: Record<MapDirection, string> = {
    n: 'North',
    s: 'South',
    e: 'East',
    w: 'West'
};

export function slugifyLocationLabel(label: string): string {
    return label
        .trim()
        .toLowerCase()
        .replace(/['']/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 48);
}

function cleanLabel(raw: string): string | null {
    let label = raw
        .replace(/\s+/g, ' ')
        .replace(/^(?:a|an|the)\s+/i, '')
        .trim();
    if (label.length < 3 || label.length > 56) return null;
    const lower = label.toLowerCase();
    if (SKIP_LABELS.has(lower)) return null;
    if (/^(?:your|their|his|her|its)\b/i.test(label)) return null;
    return label
        .split(' ')
        .map((w) => (w.length <= 3 && w === w.toLowerCase() ? w : w.charAt(0).toUpperCase() + w.slice(1)))
        .join(' ');
}

function collectMatches(text: string, pattern: RegExp, combine?: (m: RegExpExecArray) => string): string[] {
    const labels: string[] = [];
    const re = new RegExp(pattern.source, pattern.flags);
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
        const raw = combine ? combine(m) : m[1];
        const label = cleanLabel(raw ?? '');
        if (label) labels.push(label);
    }
    return labels;
}

export function extractMovementLabelsFromText(text: string): string[] {
    if (!text.trim()) return [];
    return collectMatches(text, ENTER_PATTERN);
}

export function extractMentionLabelsFromText(text: string): string[] {
    if (!text.trim()) return [];
    return collectMatches(text, NAMED_PLACE_PATTERN, (m) => `${m[1]} ${m[2]}`);
}

/** Movement + mention labels (for tests and broad extraction). */
export function extractLocationLabelsFromText(text: string): string[] {
    return [...extractMovementLabelsFromText(text), ...extractMentionLabelsFromText(text)];
}

function findLocationIdByLabel(map: ExplorationMap, label: string): string | undefined {
    const slug = slugifyLocationLabel(label);
    if (map.locations[slug]) return slug;
    const lower = label.toLowerCase();
    for (const loc of Object.values(map.locations)) {
        if (loc.label.toLowerCase() === lower || loc.id === slug) return loc.id;
    }
    return undefined;
}

function connectDirectionForLabel(
    label: string,
    travelDir?: MapDirection,
    hasMovement?: boolean
): MapDirection | undefined {
    if (hasMovement && travelDir) return travelDir;
    return inferDirectionFromLabel(label) ?? travelDir;
}

export function anchorLocationForWitnesses(
    map: ExplorationMap,
    witnessingSlots: number[]
): string | undefined {
    const counts = new Map<string, number>();
    for (const slot of witnessingSlots) {
        const locId = map.positions[String(slot)];
        if (locId) counts.set(locId, (counts.get(locId) ?? 0) + 1);
    }
    let best: string | undefined;
    let max = 0;
    for (const [locId, n] of counts) {
        if (n > max) {
            max = n;
            best = locId;
        }
    }
    if (best) return best;
    const keys = Object.keys(map.locations);
    return keys.length > 0 ? keys[0] : undefined;
}

function parseCount(raw: string): number {
    const n = Number.parseInt(raw, 10);
    if (Number.isFinite(n)) return Math.max(1, n);
    return COUNT_WORDS[raw.toLowerCase()] ?? 1;
}

function inferCreaturesPresent(
    text: string,
    locationId: string | undefined
): NonNullable<MapUpdate['present']> {
    if (!locationId) return [];
    const present: NonNullable<MapUpdate['present']> = [];
    const re = new RegExp(CREATURE_PATTERN.source, CREATURE_PATTERN.flags);
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
        const count = parseCount(m[1] ?? '1');
        const creature = (m[2] ?? '').trim();
        if (!creature) continue;
        const entityId = slugifyLocationLabel(creature.replace(/s$/, ''));
        const label = creature.charAt(0).toUpperCase() + creature.slice(1);
        present.push({ entityId, label, locationId, count });
    }
    return present;
}

function inferDoorStates(
    text: string,
    map: ExplorationMap,
    anchor: string | undefined
): NonNullable<MapUpdate['doorStates']> {
    if (!anchor) return [];
    const lower = text.toLowerCase();
    const mentionsDoor = /\bdoor\b/.test(lower);
    if (!mentionsDoor) return [];
    const open =
        /\b(?:open(?:s|ed)?|swings?\s+open|ajar|unlocked|push(?:es|ed)?\s+open)\b/.test(lower) &&
        !/\b(?:slam|shut|closed|sealed|barred|locked)\b/.test(lower);
    const closed = /\b(?:slam|shut|closed|sealed|barred|locked)\b/.test(lower);
    if (!open && !closed) return [];

    const dir = inferTravelDirection(text);
    const states: NonNullable<MapUpdate['doorStates']> = [];
    for (const conn of map.connections) {
        if (conn.from !== anchor && conn.to !== anchor) continue;
        if (dir) {
            const otherId = conn.from === anchor ? conn.to : conn.from;
            const other = map.locations[otherId];
            if (!other) continue;
            const parent = map.locations[anchor]!;
            const dx = other.x - parent.x;
            const dy = other.y - parent.y;
            const connDir =
                Math.abs(dx) >= Math.abs(dy)
                    ? dx > 0
                        ? 'e'
                        : 'w'
                    : dy > 0
                      ? 's'
                      : 'n';
            if (connDir !== dir) continue;
        }
        states.push({
            from: conn.from,
            to: conn.to,
            open: open && !closed
        });
    }
    return states;
}

function collectEventMovementLabels(
    eventTexts: Array<{ kind: string; text: string }>
): string[] {
    const labels: string[] = [];
    for (const ev of eventTexts) {
        if (ev.kind !== 'discovery' && ev.kind !== 'travel') continue;
        const trimmed = ev.text.trim();
        if (!hasMovementLanguage(trimmed)) continue;
        labels.push(...extractMovementLabelsFromText(trimmed));
        if (
            trimmed.length >= 4 &&
            trimmed.length <= 60 &&
            !/^(?:moved?|head(?:ed)?|walk(?:ed)?|go(?:ne)?|travel(?:ed)?|proceed(?:ed)?)\b/i.test(trimmed)
        ) {
            const simple = cleanLabel(trimmed.replace(/^\[[\w]+\]\s*/, ''));
            if (simple) labels.push(simple);
        }
    }
    return labels;
}

export interface InferMapUpdateInput {
    map: ExplorationMap;
    narrative: string;
    eventTexts: Array<{ kind: string; text: string }>;
    witnessingSlots: number[];
    /** Formatted player batch — checked before narrative for travel direction */
    playerTurns?: string;
    /** When bookkeeping already emitted mapUpdate.move, skip inferred moves. */
    bookkeepingHadMove?: boolean;
}

/** Heuristic mapUpdate when the bookkeeping LLM omits mapUpdate. */
export function inferMapUpdate(input: InferMapUpdateInput): MapUpdate {
    const { map, narrative, eventTexts, witnessingSlots, playerTurns, bookkeepingHadMove } =
        input;
    const combinedText = [playerTurns, narrative, ...eventTexts.map((e) => e.text)]
        .filter(Boolean)
        .join('\n');
    const movementEvidenceText = [
        narrative,
        ...eventTexts
            .filter((e) => e.kind === 'travel' || e.kind === 'discovery')
            .map((e) => e.text)
    ]
        .filter(Boolean)
        .join('\n');
    const movementCandidates: string[] = [];
    const mentionCandidates: string[] = [];

    movementCandidates.push(...collectEventMovementLabels(eventTexts));
    if (hasMovementLanguage(narrative)) {
        movementCandidates.push(...extractMovementLabelsFromText(narrative));
    }
    mentionCandidates.push(...extractMentionLabelsFromText(narrative));

    const anchor = anchorLocationForWitnesses(map, witnessingSlots);
    const travelDir = inferTravelDirection(combinedText, playerTurns);
    const narrativeHasMovement = hasMovementLanguage(movementEvidenceText);
    const discover: NonNullable<MapUpdate['discover']> = [];
    const seenIds = new Set<string>();
    let primaryNewLocationId: string | undefined;
    let primaryExistingLocationId: string | undefined;

    function processLabel(
        label: string,
        forMovement: boolean
    ): void {
        const existingId = findLocationIdByLabel(map, label);
        const id = existingId ?? slugifyLocationLabel(label);
        if (!id || seenIds.has(id)) return;
        seenIds.add(id);

        if (!existingId) {
            const appearance = regionAppearanceForDiscover(label, combinedText) as MapRegionAppearance;
            discover.push({
                id,
                label,
                ...(appearance !== 'dungeon' ? { appearance } : {}),
                ...(anchor
                    ? {
                          connectFrom: anchor,
                          connectDirection: connectDirectionForLabel(
                              label,
                              travelDir,
                              narrativeHasMovement
                          )
                      }
                    : {})
            });
            if (forMovement && !primaryNewLocationId) primaryNewLocationId = id;
        } else if (forMovement && !primaryExistingLocationId) {
            primaryExistingLocationId = existingId;
        }
    }

    for (const label of mentionCandidates) {
        processLabel(label, false);
    }
    for (const label of movementCandidates) {
        processLabel(label, true);
    }

    if (!primaryNewLocationId && narrativeHasMovement && travelDir && anchor) {
        const corridorId = `${anchor}-${travelDir}-passage`;
        if (!map.locations[corridorId]) {
            const entry = {
                id: corridorId,
                label: `${DIR_LABEL[travelDir]} Passage`,
                connectFrom: anchor,
                connectDirection: travelDir
            };
            discover.push(entry);
            primaryNewLocationId = corridorId;
        } else {
            primaryExistingLocationId = corridorId;
        }
    }

    const move: NonNullable<MapUpdate['move']> = [];

    if (!bookkeepingHadMove) {
        const returnRe = new RegExp(RETURN_PATTERN.source, RETURN_PATTERN.flags);
        let ret: RegExpExecArray | null;
        while ((ret = returnRe.exec(narrative)) !== null) {
            const label = cleanLabel(ret[1] ?? '');
            if (!label) continue;
            const locId = findLocationIdByLabel(map, label);
            if (!locId) continue;
            for (const slot of witnessingSlots) {
                move.push({ slot: String(slot), locationId: locId });
            }
        }

        if (primaryNewLocationId) {
            for (const slot of witnessingSlots) {
                if (map.positions[String(slot)] !== primaryNewLocationId) {
                    move.push({ slot: String(slot), locationId: primaryNewLocationId });
                }
            }
        } else if (primaryExistingLocationId) {
            for (const slot of witnessingSlots) {
                if (map.positions[String(slot)] !== primaryExistingLocationId) {
                    move.push({ slot: String(slot), locationId: primaryExistingLocationId });
                }
            }
        }
    }

    const sceneLocationId = primaryNewLocationId ?? primaryExistingLocationId ?? anchor;
    const present = inferCreaturesPresent(combinedText, sceneLocationId);
    const doorStates = inferDoorStates(combinedText, map, anchor);
    const inferredLandmarks = inferLandmarksFromText(combinedText);
    const landmarks =
        sceneLocationId && inferredLandmarks.length > 0
            ? inferredLandmarks.map((lm) => ({ locationId: sceneLocationId, ...lm }))
            : [];

    return {
        ...(discover.length > 0 ? { discover } : {}),
        ...(move.length > 0 ? { move } : {}),
        ...(present.length > 0 ? { present } : {}),
        ...(doorStates.length > 0 ? { doorStates } : {}),
        ...(landmarks.length > 0 ? { landmarks } : {})
    };
}

function mergeDiscoverEntries(
    primary: NonNullable<MapUpdate['discover']>,
    inferred: NonNullable<MapUpdate['discover']>
): NonNullable<MapUpdate['discover']> {
    const byId = new Map<string, NonNullable<MapUpdate['discover']>[number]>();
    for (const d of [...primary, ...inferred]) {
        const prev = byId.get(d.id);
        if (!prev) {
            byId.set(d.id, { ...d });
            continue;
        }
        byId.set(d.id, {
            ...prev,
            ...d,
            connectDirection: d.connectDirection ?? prev.connectDirection,
            connectFrom: d.connectFrom ?? prev.connectFrom,
            label: d.label?.trim() ? d.label : prev.label,
            appearance: d.appearance ?? prev.appearance
        });
    }
    return [...byId.values()];
}

function mergeMoveEntries(
    primary: NonNullable<MapUpdate['move']>,
    inferred: NonNullable<MapUpdate['move']>
): NonNullable<MapUpdate['move']> {
    const bySlot = new Map<string, NonNullable<MapUpdate['move']>[number]>();
    for (const m of primary) {
        bySlot.set(m.slot, m);
    }
    for (const m of inferred) {
        if (!bySlot.has(m.slot)) {
            bySlot.set(m.slot, m);
        }
    }
    return [...bySlot.values()];
}

export function mergeMapUpdates(primary?: MapUpdate, inferred?: MapUpdate): MapUpdate | undefined {
    const discover = mergeDiscoverEntries(primary?.discover ?? [], inferred?.discover ?? []);
    const move = mergeMoveEntries(primary?.move ?? [], inferred?.move ?? []);
    const doorStates = [...(primary?.doorStates ?? []), ...(inferred?.doorStates ?? [])];
    const present = [...(primary?.present ?? []), ...(inferred?.present ?? [])];
    const clearPresent = [...(primary?.clearPresent ?? []), ...(inferred?.clearPresent ?? [])];
    const landmarks = [...(primary?.landmarks ?? []), ...(inferred?.landmarks ?? [])];
    if (
        discover.length === 0 &&
        move.length === 0 &&
        doorStates.length === 0 &&
        present.length === 0 &&
        clearPresent.length === 0 &&
        landmarks.length === 0
    ) {
        return primary;
    }
    return {
        discover: discover.length ? discover : undefined,
        move: move.length ? move : undefined,
        doorStates: doorStates.length ? doorStates : undefined,
        present: present.length ? present : undefined,
        clearPresent: clearPresent.length ? clearPresent : undefined,
        landmarks: landmarks.length ? landmarks : undefined
    };
}
