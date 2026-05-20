import type { MapUpdate } from '../bookkeeping/bookkeeping';
import type { ExplorationMap } from '../types';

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
    /\b(?:enter(?:ing)?|reach(?:ing)?|arrive(?:s|d)? at|step(?:s|ped)? into|pass(?:es|ed)? into|head(?:s|ed)? (?:into|down)|descend(?:s|ed)? (?:into|to)|climb(?:s|ged)? (?:into|up to)|walk(?:s|ed)? into|emerge(?:s|d)? in|find(?: yourselves)? in|come to|cross(?:es|ed)? into|venture(?:s|d)? into|explore(?:s|d)?|proceed(?:s|ed)? (?:into|to)|make your way (?:into|to)|push(?:es|ed)? (?:into|through)|open(?:s|ed)? (?:into|the))\s+(?:the\s+)?([A-Za-z][A-Za-z0-9\s''-]{2,50}?)(?=[.,!?;:\n]|$|\s+and\s|\s+where\s|\s+as\s|\s+with\s)/gi;

const NAMED_PLACE_PATTERN =
    /\b(?:the\s+)?([A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,4})\s+(room|hall|corridor|passage|tunnel|cavern|cave|chamber|antechamber|landing|stairs|stairwell|alcove|gallery|vault|crypt|cellar|grotto|antechamber|foyer|nave|sanctum)\b/g;

const RETURN_PATTERN =
    /\b(?:return(?:s|ed)? to|back to|retreat(?:s|ed)? to|head(?:s|ed)? back to|make your way back to)\s+(?:the\s+)?([A-Za-z][A-Za-z0-9\s''-]{2,50}?)(?=[.,!?;:\n]|$)/gi;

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

export function extractLocationLabelsFromText(text: string): string[] {
    if (!text.trim()) return [];
    const found: string[] = [];
    found.push(...collectMatches(text, ENTER_PATTERN));
    found.push(
        ...collectMatches(text, NAMED_PLACE_PATTERN, (m) => `${m[1]} ${m[2]}`)
    );
    return found;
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

export interface InferMapUpdateInput {
    map: ExplorationMap;
    narrative: string;
    eventTexts: Array<{ kind: string; text: string }>;
    witnessingSlots: number[];
}

/** Heuristic mapUpdate when the bookkeeping LLM omits mapUpdate. */
export function inferMapUpdate(input: InferMapUpdateInput): MapUpdate {
    const { map, narrative, eventTexts, witnessingSlots } = input;
    const candidates: string[] = [];

    for (const ev of eventTexts) {
        if (ev.kind === 'discovery' || ev.kind === 'travel') {
            candidates.push(...extractLocationLabelsFromText(ev.text));
            const trimmed = ev.text.trim();
            if (trimmed.length >= 4 && trimmed.length <= 60) {
                const simple = cleanLabel(trimmed.replace(/^\[[\w]+\]\s*/, ''));
                if (simple) candidates.push(simple);
            }
        }
    }

    candidates.push(...extractLocationLabelsFromText(narrative));

    const anchor = anchorLocationForWitnesses(map, witnessingSlots);
    const discover: NonNullable<MapUpdate['discover']> = [];
    const seenIds = new Set<string>();
    let primaryNewLocationId: string | undefined;
    let primaryExistingLocationId: string | undefined;

    for (const label of candidates) {
        const existingId = findLocationIdByLabel(map, label);
        const id = existingId ?? slugifyLocationLabel(label);
        if (!id || seenIds.has(id)) continue;
        seenIds.add(id);

        if (!existingId) {
            discover.push({
                id,
                label,
                ...(anchor ? { connectFrom: anchor } : {})
            });
            if (!primaryNewLocationId) primaryNewLocationId = id;
        } else if (!primaryExistingLocationId) {
            primaryExistingLocationId = existingId;
        }
    }

    const move: NonNullable<MapUpdate['move']> = [];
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

    return {
        ...(discover.length > 0 ? { discover } : {}),
        ...(move.length > 0 ? { move } : {})
    };
}

export function mergeMapUpdates(primary?: MapUpdate, inferred?: MapUpdate): MapUpdate | undefined {
    const discover: NonNullable<MapUpdate['discover']> = [];
    const seenDiscover = new Set<string>();
    for (const d of [...(primary?.discover ?? []), ...(inferred?.discover ?? [])]) {
        if (seenDiscover.has(d.id)) continue;
        seenDiscover.add(d.id);
        discover.push(d);
    }
    const move = [...(primary?.move ?? []), ...(inferred?.move ?? [])];
    if (discover.length === 0 && move.length === 0) return primary;
    return { discover: discover.length ? discover : undefined, move: move.length ? move : undefined };
}
