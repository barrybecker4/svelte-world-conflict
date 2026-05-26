import type { MapUpdate } from '../bookkeeping/bookkeeping';
import type { CharacterSheet, ExplorationMap } from '../types';
import {
    buildNameSlots,
    slotsMentionedInTextLoose
} from '../party/partyLayoutFromText';
import {
    hasMovementLanguage,
    inferDirectionFromLabel,
    inferTravelDirection,
    parseMapDirection,
    type MapDirection
} from './mapDirections';
import { inferLandmarksFromText } from './mapLandmarks';
import { locationMapLevel } from './mapLevels';
import {
    inferIndoorFromScene,
    inferRegionAppearanceFromText,
    isOutdoorLocation,
    isSurfaceLocation,
    regionAppearanceForDiscover,
    shouldTreatAsIndoorLocation
} from './mapRegionAppearance';
import { isCorridorLabel } from './explorationMapGrid';
import { applyMapUpdate } from './explorationMap';
import { persistBlueprintDoorStates } from '../level/levelState';
import type { GameRecord, MapRegionAppearance } from '../types';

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
    'ravine',
    'bottom',
    'descend',
    'ascend',
    'climb',
    'inside',
    'outside'
]);

const LOCATIONISH_NOUN_PATTERN =
    /\b(?:room|hall|corridor|passage|tunnel|cavern|cave|chamber|landing|stairs?|stairwell|alcove|gallery|vault|crypt|cellar|grotto|foyer|nave|sanctum|ravine|grove|meadow|thicket|glade|ridge|path|trail|approach|entrance|door|gate|bridge)\b/i;

const ENTER_PATTERN =
    /\b(?:enter(?:s|ed|ing)?|reach(?:ing|es|ed)?|arrive(?:s|d)? at|step(?:s|ped)? into|pass(?:es|ed)? into|head(?:s|ed)? (?:into|down)|descend(?:s|ed)? (?:into|to)|climb(?:s|ged)? (?:into|up to)|walk(?:s|ed)? into|emerge(?:s|d)? in|find(?: yourselves)? in|come to|cross(?:es|ed)? into|venture(?:s|d)? into|explore(?:s|d)?|proceed(?:s|ed)? (?:into|to)|make your way (?:into|to)|push(?:es|ed)? (?:into|through)|open(?:s|ed)? (?:into|the))\s+(?:the\s+)?([A-Za-z][A-Za-z0-9\s''-]{2,50}?)(?=[.,!?;:\n]|$|\s+and\s|\s+where\s|\s+as\s|\s+with\s)/gi;

const LEAD_TO_PATTERN =
    /\blead(?:s|ing)?(?:\s+[A-Za-z']+)?\s+to\s+(?:a\s+|the\s+)?([A-Za-z][A-Za-z0-9\s',-]{2,50}?)(?=[.!?;:\n]|$|\s+and\s|\s+where\s|\s+as\s|\s+with\s|\s+dominated|\s+that\b|\s+approximately\b)/gi;

const GIVE_WAY_PATTERN =
    /\bgives?\s+way\s+to\s+(?:a\s+|the\s+)?([A-Za-z][A-Za-z0-9\s',-]{2,50}?)(?=[.,!?;:\n]|$|\s+The\s+air\b|\s+A\s+faint\b)/gi;

const TAKE_TARGET_PATTERN =
    /\btake(?:s)?\s+(?:the\s+)?([A-Za-z][A-Za-z0-9\s'-]{2,50}?)(?=[.!?;:\n]|$)/gi;

const DESCRIPTIVE_ROOM_PATTERN =
    /\b(?:a|the)\s+((?:small,?\s+)?(?:circular|round|domed)\s+room)\b/gi;

const NAMED_PLACE_PATTERN =
    /\b(?:the\s+)?([A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,4})\s+(room|hall|corridor|passage|tunnel|cavern|cave|chamber|antechamber|landing|stairs|stairwell|alcove|gallery|vault|crypt|cellar|grotto|antechamber|foyer|nave|sanctum)\b/g;

const RETURN_PATTERN =
    /\b(?:return(?:s|ed|ing)? to|back to|retreat(?:s|ed)? to|head(?:s|ed)? back to|make your way back to|(?:go|lead|take|bring|escort|guide)(?:s|ed|ing)? back to)\s+(?:the\s+)?([A-Za-z][A-Za-z0-9\s''-]{2,50}?)(?=[.,!?;:\n]|$)/gi;

/** Travel back to the surface, town, or village (not a named dungeon room). */
const SURFACE_RETURN_INTENT =
    /\b(?:(?:go|head|lead|return|retreat|travel|take|bring|escort|guide|walk|run)(?:s|ed|ing)?\s+(?:\w+\s+){0,12}?(?:all the way\s+)?back\s+(?:up\s+)?to\s+(?:the\s+)?(?:nearest\s+)?(?:surface|town|village)|(?:ascend|climb|emerge|exit|travel)(?:s|ed|ing)?\s+(?:\w+\s+){0,10}?(?:to|into|onto|back to)\s+(?:the\s+)?(?:surface|town|village|grove|daylight|(?:open\s+)?air)|(?:to|into|back to)\s+(?:the\s+)?(?:nearest\s+)?town|(?:to|into)\s+(?:the\s+)?(?:surface|market(?:\s+square)?)|back\s+up\s+to\s+(?:the\s+)?surface)\b/i;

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

function movementDestinationScore(label: string, combinedText: string): number {
    let score = 0;
    if (!isCorridorLabel(label)) score += 2;
    if (regionAppearanceForDiscover(label, combinedText) !== 'dungeon') score += 1;
    return score;
}

function anchorIsOutdoor(map: ExplorationMap, anchor: string | undefined): boolean {
    return anchor ? isOutdoorLocation(map, anchor) : false;
}

function outdoorMovementLabel(text: string): string | null {
    for (const label of collectMatches(text, GIVE_WAY_PATTERN)) {
        const cleaned = cleanLabel(label);
        if (cleaned && inferRegionAppearanceFromText(cleaned) === 'outdoor') {
            return cleaned;
        }
    }
    return null;
}

function preferMovementDestination(
    currentId: string | undefined,
    currentLabel: string | undefined,
    nextId: string,
    nextLabel: string,
    combinedText: string
): string {
    if (!currentId) return nextId;
    const currentScore = movementDestinationScore(currentLabel ?? '', combinedText);
    const nextScore = movementDestinationScore(nextLabel, combinedText);
    if (nextScore > currentScore) return nextId;
    if (nextScore < currentScore) return currentId;
    if (isCorridorLabel(currentLabel ?? '') && !isCorridorLabel(nextLabel)) return nextId;
    return currentId;
}

function labelForDiscoverId(
    discover: NonNullable<MapUpdate['discover']>,
    id: string
): string | undefined {
    return discover.find((d) => d.id === id)?.label;
}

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
    const words = label.split(/\s+/).filter(Boolean);
    if (
        words.length >= 4 &&
        !LOCATIONISH_NOUN_PATTERN.test(label) &&
        !/^(?:north|south|east|west|northern|southern|eastern|western)\b/i.test(label)
    ) {
        return null;
    }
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
    return [
        ...collectMatches(text, ENTER_PATTERN),
        ...collectMatches(text, LEAD_TO_PATTERN),
        ...collectMatches(text, GIVE_WAY_PATTERN),
        ...collectMatches(text, TAKE_TARGET_PATTERN),
        ...collectMatches(text, DESCRIPTIVE_ROOM_PATTERN)
    ];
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

export function hasSurfaceReturnIntent(text: string): boolean {
    return SURFACE_RETURN_INTENT.test(text);
}

/** Best existing above-ground location when the party returns to town or the surface. */
export function findBestSurfaceLocation(map: ExplorationMap, text = ''): string | undefined {
    const candidates: Array<{ id: string; score: number }> = [];
    const lowerText = text.toLowerCase();
    const wantsTown = /\b(?:town|village|market(?:\s+square)?|square)\b/i.test(lowerText);

    for (const id of Object.keys(map.locations)) {
        if (locationMapLevel(map, id) < 0) continue;
        if (shouldTreatAsIndoorLocation(map, id)) continue;

        const label = `${map.locations[id]?.label ?? ''} ${id}`;
        let score = 0;
        if (/\b(?:town\s+square|market\s+square)\b/i.test(label)) score = 100;
        else if (/\b(?:town|village)\b/i.test(label)) score = 90;
        else if (/\bgrove\b/i.test(label)) score = wantsTown ? 85 : 80;
        else if (/\b(?:ravine|surface|approach)\b/i.test(label)) score = wantsTown ? 30 : 70;
        else if (isSurfaceLocation(map, id) || isOutdoorLocation(map, id)) score = 50;
        else continue;

        if (lowerText.includes(id.replace(/-/g, ' '))) score += 15;
        if (lowerText.includes((map.locations[id]?.label ?? '').toLowerCase())) score += 15;
        if (score >= 50) candidates.push({ id, score });
    }

    candidates.sort((a, b) => b.score - a.score);
    return candidates[0]?.id;
}

function resolveSurfaceReturnLocation(
    map: ExplorationMap,
    text: string,
    anchor: string | undefined
): { existingId?: string; discover?: NonNullable<MapUpdate['discover']>[number] } {
    const existing = findBestSurfaceLocation(map, text);
    if (existing) return { existingId: existing };

    for (const phrase of ['Town Square', 'Market Square', 'Town', 'Village', 'Grove']) {
        const id = findLocationIdByLabel(map, phrase);
        if (id && locationMapLevel(map, id) >= 0 && !shouldTreatAsIndoorLocation(map, id)) {
            return { existingId: id };
        }
    }

    if (!anchor) return {};
    return {
        discover: {
            id: 'town-square',
            label: 'Town Square',
            connectFrom: anchor,
            connectDirection: 'n',
            appearance: 'outdoor'
        }
    };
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

const DOOR_OPEN_NORMAL =
    /\b(?:open(?:s|ed|ing)?|swings?\s+open|ajar|unlocked|push(?:es|ed)?\s+open)\b/;
const DOOR_BROKEN_OPEN =
    /\b(?:smash(?:es|ed|ing)?|break(?:s|ing)?|burst(?:s|ing)?|batter(?:s|ed|ing)?|kick(?:s|ed)?|bash(?:es|ed)?|ram(?:s|med)?|splinter(?:s|ed)?)\s+(?:through|down|open|in)?\s*(?:the\s+)?door\b|\bdoor\s+(?:creaks|groans|splinters|shatters|bursts|gives way|falls|breaks)\b|\b(?:gives way|broken down|broken open|torn down)\b.*\bdoor\b|\b(?:slip|steps?|walks?|pushes?)\s+through\s+(?:the\s+)?(?:opening|breach|gap)\b|\bon the other side of the door\b/;
const PASSAGE_OPEN =
    /\b(?:way|passage|path|route|exit)\s+is\s+(?:now\s+)?(?:open|clear|unblocked|free)\b|\b(?:now\s+)?that\s+the\s+way\s+is\s+open\b/;
const PASSAGE_FEATURE = /\b(?:tunnel|passage|corridor|hallway)\b/;
const PASSAGE_TRAVEL =
    /\b(?:down|along|into|through|head(?:s|ed|ing)?(?:\s+down|\s+along)?)\s+(?:the\s+)?(?:(?:\w+[-']?\w*\s+){0,5})?(?:tunnel|passage|corridor)\b|\b(?:tunnel|passage)\s+(?:to|leading)\s+(?:the\s+)?(?:north|south|east|west)\b/i;
const PASSAGE_REVEALED =
    /\breveal(?:s|ed)?\s+(?:a\s+)?(?:(?:hidden|secret|narrow)\s+)?(?:tunnel|passage)\b/i;
const PASSAGE_DIR_HINT =
    /\b(?:tunnel|passage)\b[^.\n]{0,48}\b(?:north|south|east|west)\b|\b(?:north|south|east|west)\b[^.\n]{0,48}\b(?:tunnel|passage)\b/i;
const DOOR_CLOSED =
    /\b(?:slam(?:s|med)?|shut|sealed|barred|locked)\b|\bclosed\s+door\b/;

/** Infer door open/close along connections from the current room anchor. */
export function inferDoorStatesFromText(
    text: string,
    map: ExplorationMap,
    anchor: string | undefined
): NonNullable<MapUpdate['doorStates']> {
    if (!anchor) return [];
    const lower = text.toLowerCase();
    const mentionsDoor = /\bdoor\b/.test(lower);
    const mentionsPassage = PASSAGE_FEATURE.test(lower);
    const brokenOpen = DOOR_BROKEN_OPEN.test(lower);
    const passageOpen = PASSAGE_OPEN.test(lower);
    const passageTravel = PASSAGE_TRAVEL.test(lower);
    const passageRevealed = PASSAGE_REVEALED.test(lower);
    const passageDirHint = PASSAGE_DIR_HINT.test(lower) && Boolean(parseMapDirection(text));
    if (!mentionsDoor && !passageOpen && !mentionsPassage) return [];

    const openNormal =
        DOOR_OPEN_NORMAL.test(lower) && !DOOR_CLOSED.test(lower);
    const open =
        brokenOpen ||
        openNormal ||
        passageOpen ||
        passageTravel ||
        passageRevealed ||
        passageDirHint ||
        (mentionsPassage && hasMovementLanguage(lower));
    const closed =
        !brokenOpen &&
        !passageOpen &&
        !passageTravel &&
        !passageRevealed &&
        !passageDirHint &&
        DOOR_CLOSED.test(lower);
    if (!open && !closed) return [];

    const dir =
        inferTravelDirection(text) ??
        (PASSAGE_DIR_HINT.test(lower) ? parseMapDirection(text) : undefined);
    if (passageOpen && !dir && !mentionsDoor) return [];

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

export function applyInferredDoorStatesFromText(
    game: GameRecord,
    text: string,
    anchor: string | undefined,
    witnessingSlots: number[]
): boolean {
    const map = game.dnd.explorationMap;
    if (!map || !anchor) return false;
    const doorStates = inferDoorStatesFromText(text, map, anchor);
    if (doorStates.length === 0) return false;
    applyMapUpdate(map, { doorStates }, witnessingSlots);
    persistBlueprintDoorStates(game, doorStates);
    return true;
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
    /** When bookkeeping already changed a witness position, skip inferred moves. */
    bookkeepingHadMove?: boolean;
    /** PC sheets — used to move only characters who travel in split-party scenes */
    sheets?: Record<string, CharacterSheet>;
}

/** Infer which witnessing slots actually travel this turn (split-party aware). */
export function inferMovingWitnessSlots(
    text: string,
    witnessingSlots: number[],
    sheets?: Record<string, CharacterSheet>
): number[] {
    if (witnessingSlots.length <= 1 || !sheets) return witnessingSlots;

    const nameSlots = buildNameSlots(sheets).filter((n) => witnessingSlots.includes(n.slot));
    if (nameSlots.length <= 1) return witnessingSlots;

    const clauses = text
        .split(/\s+while\s+|\s*;\s*|\.\s+(?=[A-Z(])/i)
        .map((s) => s.replace(/\s+/g, ' ').trim())
        .filter((s) => s.length > 0);

    const moving = new Set<number>();
    const staying = new Set<number>();

    const stationaryRe =
        /\b(?:read(?:s|ing)?|stud(?:y|ies|ying)|wait(?:s|ing)?|stay(?:s|ing)?|remain(?:s|ing)?|guard(?:s|ing)?|watch(?:es|ing)?|examine(?:s|ing)?|search(?:es|ing)?|lo(?:ok|oks)(?:\s+at|\s+over)?|open(?:s|ing)?(?:\s+the\s+(?:book|scroll|tome))?)\b/i;

    for (const clause of clauses) {
        const mentioned = slotsMentionedInTextLoose(clause, nameSlots).filter((s) =>
            witnessingSlots.includes(s)
        );
        if (mentioned.length === 0) continue;

        const clauseMoves = hasMovementLanguage(clause);
        const clauseStays = stationaryRe.test(clause) && !clauseMoves;

        const leavingMatch = clause.match(/\bleaving\s+([^.!?]+)/i);
        if (leavingMatch) {
            for (const slot of slotsMentionedInTextLoose(leavingMatch[0], nameSlots)) {
                if (witnessingSlots.includes(slot)) staying.add(slot);
            }
        }

        if (clauseStays) {
            for (const slot of mentioned) staying.add(slot);
            continue;
        }

        if (clauseMoves) {
            for (const slot of mentioned) {
                if (!staying.has(slot)) moving.add(slot);
            }
        }
    }

    if (moving.size > 0 && moving.size < witnessingSlots.length) {
        return [...moving];
    }
    return witnessingSlots;
}

function hasConnection(map: ExplorationMap, from: string, to: string): boolean {
    return map.connections.some(
        (conn) =>
            (conn.from === from && conn.to === to) || (conn.from === to && conn.to === from)
    );
}

/** True when bookkeeping mapUpdate.move changes position to a reachable/discovered target. */
export function bookkeepingHadMeaningfulMove(
    map: ExplorationMap,
    move?: MapUpdate['move'],
    discover?: MapUpdate['discover']
): boolean {
    if (!move?.length) return false;
    const discoveredThisTurn = new Set((discover ?? []).map((d) => d.id.trim()).filter(Boolean));
    return move.some((m) => {
        const targetId = m.locationId.trim();
        if (!targetId) return false;
        const currentId = map.positions[m.slot];
        if (!currentId || currentId === targetId) return false;
        if (discoveredThisTurn.has(targetId)) return true;
        if (!map.locations[targetId]) return false;
        return hasConnection(map, currentId, targetId);
    });
}

/** Cardinal from bare movement verbs when no direction appears in text (e.g. "descend"). */
function inferVerbTravelDirection(text: string): MapDirection | undefined {
    if (/\b(?:descend(?:s|ed|ing)?|climb\s+down|go\s+down|head\s+down)\b/i.test(text)) return 's';
    if (/\b(?:ascend(?:s|ed|ing)?|climb\s+up|go\s+up|head\s+up|climb\s+the\s+stairs?)\b/i.test(text)) {
        return 'n';
    }
    return undefined;
}

/** Heuristic mapUpdate when the bookkeeping LLM omits mapUpdate. */
export function inferMapUpdate(input: InferMapUpdateInput): MapUpdate {
    const { map, narrative, eventTexts, witnessingSlots, playerTurns, bookkeepingHadMove, sheets } =
        input;
    const combinedText = [playerTurns, narrative, ...eventTexts.map((e) => e.text)]
        .filter(Boolean)
        .join('\n');
    const movementEvidenceText = [
        playerTurns,
        narrative,
        ...eventTexts
            .filter((e) => e.kind === 'travel' || e.kind === 'discovery')
            .map((e) => e.text)
    ]
        .filter(Boolean)
        .join('\n');
    const movementCandidates: string[] = [];
    const mentionCandidates: string[] = [];

    if (hasMovementLanguage(narrative)) {
        movementCandidates.push(...extractMovementLabelsFromText(narrative));
    }
    if (playerTurns?.trim() && hasMovementLanguage(playerTurns)) {
        movementCandidates.push(...extractMovementLabelsFromText(playerTurns));
    }
    movementCandidates.push(...collectEventMovementLabels(eventTexts));
    mentionCandidates.push(...extractMentionLabelsFromText(narrative));

    const anchor = anchorLocationForWitnesses(map, witnessingSlots);
    const travelDir =
        inferTravelDirection(combinedText, playerTurns) ?? inferVerbTravelDirection(combinedText);
    const movementDetected = hasMovementLanguage(movementEvidenceText);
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
            const parentOutdoor =
                anchorIsOutdoor(map, anchor) && !inferIndoorFromScene(combinedText);
            const appearance = regionAppearanceForDiscover(label, combinedText, undefined, {
                parentOutdoor
            }) as MapRegionAppearance;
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
                              movementDetected
                          )
                      }
                    : {})
            });
            if (forMovement && !primaryNewLocationId) primaryNewLocationId = id;
            else if (forMovement) {
                primaryNewLocationId = preferMovementDestination(
                    primaryNewLocationId,
                    labelForDiscoverId(discover, primaryNewLocationId!),
                    id,
                    label,
                    combinedText
                );
            }
        } else if (forMovement) {
            primaryExistingLocationId = preferMovementDestination(
                primaryExistingLocationId,
                existingId ? map.locations[existingId]?.label : undefined,
                existingId,
                label,
                combinedText
            );
        }
    }

    for (const label of movementCandidates) {
        processLabel(label, true);
    }
    for (const label of mentionCandidates) {
        processLabel(label, false);
    }

    if (!primaryNewLocationId && !primaryExistingLocationId && movementDetected && discover.length === 1) {
        primaryNewLocationId = discover[0]!.id;
    }

    if (!primaryNewLocationId && movementDetected && travelDir && anchor && !hasSurfaceReturnIntent(combinedText)) {
        const parentOutdoor = anchorIsOutdoor(map, anchor);
        const outdoorLabel = parentOutdoor ? outdoorMovementLabel(combinedText) : null;
        const passageLabel = outdoorLabel ?? `${DIR_LABEL[travelDir]} Passage`;
        const corridorId = outdoorLabel
            ? slugifyLocationLabel(outdoorLabel)
            : `${anchor}-${travelDir}-passage`;
        if (!map.locations[corridorId]) {
            const appearance = regionAppearanceForDiscover(passageLabel, combinedText, undefined, {
                parentOutdoor
            });
            const entry = {
                id: corridorId,
                label: passageLabel,
                connectFrom: anchor,
                connectDirection: travelDir,
                ...(appearance !== 'dungeon' ? { appearance } : {})
            };
            discover.push(entry);
            primaryNewLocationId = corridorId;
        } else {
            primaryExistingLocationId = corridorId;
        }
    }

    if (hasSurfaceReturnIntent(combinedText)) {
        const surfaceReturn = resolveSurfaceReturnLocation(map, combinedText, anchor);
        if (surfaceReturn.existingId) {
            primaryNewLocationId = undefined;
            primaryExistingLocationId = surfaceReturn.existingId;
        } else if (surfaceReturn.discover) {
            const entry = surfaceReturn.discover;
            if (!seenIds.has(entry.id)) {
                discover.push(entry);
                seenIds.add(entry.id);
            }
            primaryNewLocationId = entry.id;
            primaryExistingLocationId = undefined;
        }
    }

    const move: NonNullable<MapUpdate['move']> = [];
    const movingSlots = inferMovingWitnessSlots(combinedText, witnessingSlots, sheets);

    if (!bookkeepingHadMove) {
        const returnRe = new RegExp(RETURN_PATTERN.source, RETURN_PATTERN.flags);
        let ret: RegExpExecArray | null;
        while ((ret = returnRe.exec(narrative)) !== null) {
            const label = cleanLabel(ret[1] ?? '');
            if (!label) continue;
            const locId = findLocationIdByLabel(map, label);
            if (!locId) continue;
            for (const slot of movingSlots) {
                move.push({ slot: String(slot), locationId: locId });
            }
        }

        if (primaryNewLocationId) {
            for (const slot of movingSlots) {
                if (map.positions[String(slot)] !== primaryNewLocationId) {
                    move.push({ slot: String(slot), locationId: primaryNewLocationId });
                }
            }
        } else if (primaryExistingLocationId) {
            for (const slot of movingSlots) {
                if (map.positions[String(slot)] !== primaryExistingLocationId) {
                    move.push({ slot: String(slot), locationId: primaryExistingLocationId });
                }
            }
        }
    }

    const sceneLocationId = primaryNewLocationId ?? primaryExistingLocationId ?? anchor;
    const present = inferCreaturesPresent(combinedText, sceneLocationId);
    const doorStates = inferDoorStatesFromText(combinedText, map, anchor);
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
    inferred: NonNullable<MapUpdate['move']>,
    map?: ExplorationMap,
    pendingDiscoverIds?: Set<string>
): NonNullable<MapUpdate['move']> {
    const bySlot = new Map<string, NonNullable<MapUpdate['move']>[number]>();
    for (const m of primary) {
        bySlot.set(m.slot, m);
    }
    for (const m of inferred) {
        const existing = bySlot.get(m.slot);
        if (!existing) {
            bySlot.set(m.slot, m);
            continue;
        }
        if (!map) continue;
        const current = map.positions[m.slot];
        const primaryTarget = existing.locationId.trim();
        const inferredTarget = m.locationId.trim();
        const primaryResolvable = Boolean(
            primaryTarget && (map.locations[primaryTarget] || pendingDiscoverIds?.has(primaryTarget))
        );
        const primaryNoOp =
            !primaryResolvable || primaryTarget === current;
        const inferredChanges = inferredTarget && inferredTarget !== current;
        if (primaryNoOp && inferredChanges) {
            bySlot.set(m.slot, m);
        }
    }
    return [...bySlot.values()];
}

export function mergeMapUpdates(
    primary?: MapUpdate,
    inferred?: MapUpdate,
    map?: ExplorationMap
): MapUpdate | undefined {
    const discover = mergeDiscoverEntries(primary?.discover ?? [], inferred?.discover ?? []);
    const pendingDiscoverIds = new Set(discover.map((d) => d.id.trim()).filter(Boolean));
    const move = mergeMoveEntries(
        primary?.move ?? [],
        inferred?.move ?? [],
        map,
        pendingDiscoverIds
    );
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
