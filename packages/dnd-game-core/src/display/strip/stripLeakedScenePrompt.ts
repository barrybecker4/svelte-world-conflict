const SCENE_PROMPT_DESCRIPTOR_LINE = /^(?:pc-\d+|[a-z0-9][a-z0-9-]{1,40})\s*\([^)\n]{1,120}\):\s+.{12,}$/i;

const SCENE_PROMPT_LEAK_MARKER =
    /\b(?:locked appearance|fixed face|fixed skin tone|full-body outfit|never change clothing|silhouette|iconic\s+\w+\s+gear|preserve\s+their\s+exact)\b/i;

const EXPLORATION_MAP_HEADER = /^\s*(?:the\s+)?(?:current\s+)?exploration\s+map\b/i;
const EXPLORATION_MAP_EXPOSITION = /^\s*(?:the\s+)?(?:current\s+)?exposition\s+map\b/i;
const MAP_CREATURE_TOKENS_HEADER = /^\s*MAP CREATURE TOKENS(?:\s+AT\s+PARTY\s+ROOM)?\b/i;
const VISUAL_REGISTRY_HEADER = /^\s*CURRENT VISUAL REGISTRY\s*:?\s*$/i;
const ROOM_EXITS_HEADER = /^\s*ROOM EXITS FROM PARTY POSITION\b/i;
const VALIDATED_MOVE_HEADER = /^\s*VALIDATED\s+MOVE\s*:/i;
const BLOCKED_MOVE_HEADER = /^\s*BLOCKED\s+MOVE\s*:/i;
const AUTHORITATIVE_BEAT_PLAN_HEADER = /^\s*AUTHORITATIVE\s+PLAYER\s+BEAT\s+PLAN\b/i;
const CURRENT_ROOM_HEADER = /^\s*Current Room:\s/i;
const COMPASS_NAV_HEADER = /^\s*(?:the\s+)?compass\s+nav\b/i;
const BEAT_PLAN_JSON_LINE =
    /^\s*["']?(?:movement|rolls|doorStates|spellCasts|partyLayout|defeatedEntities|attacks|damage|status)["']?\s*:/i;
const LEAKED_KIND_LABEL_LINE = /^(?:Action|Speech|Ooc)\s*$/i;
const COMPASS_EXIT_LINE = /^\s*(?:north|south|east|west)\s*(?:->|→)\s*[\w-]+\s*\([^)]+\)\s*\[(?:open|blocked[^\]]*)]/i;
/** Mechanical COMPASS NAV dump lines only — not conversational OOC answers like "West: no passage on the map". */
const COMPASS_NAV_STATUS_LINE =
    /^\s*(?:north|south|east|west)\s*:\s*(?:no passage|open|blocked)\b(?:\s*(?:—|-|–|\u2014).*(?:solid wall|dead-end|do not describe|map button)|\s*(?:→|->)\s*[\w-]+\s*\()/i;
const TRAILING_DM_PROMPT_LINE = /^(?:please proceed\.?|what do you do next\??|how do you proceed\??)\s*$/i;
const PC_JSON_STAT_LINE = /^pc-\d+\s*:\s*\{/i;
const MAP_DUMP_LINE =
    /^-\s+(?:slot \d+ at |[a-z0-9][a-z0-9-]*(?:\s*<->\s*[a-z0-9][a-z0-9-]*)?(?:\s*:|\s*$)|\w[\w-]*\s*->\s*\w)/i;
const MAP_ENTITY_TOKEN_LINE = /^\s*-\s+.+\(entityId:\s/i;
const MOVEMENT_JSON_LEAK = /\bto move:\s*movement\s*\{/i;

/** DM echoed server prompt blocks inline after prose (same line, no newline). */
const INLINE_INTERNAL_LEAK =
    /\s*(?:the\s+)?(?:<\s*[^<>\n]{1,120}\s*>\s*)?(?:COMPASS\s+NAV|MAP CREATURE TOKENS(?:\s+AT\s+PARTY\s+ROOM)?|ROOM EXITS FROM PARTY POSITION|VALIDATED\s+MOVE|BLOCKED\s+MOVE|AUTHORITATIVE\s+PLAYER\s+BEAT\s+PLAN\b)\s*(?:\([^)]*\))?\s*:?\s*[\s\S]*/i;

function splitLines(text: string): string[] {
    return text.replace(/\r\n/g, '\n').split('\n');
}

function isInternalSectionHeader(line: string): boolean {
    const trimmed = line.trim();
    return (
        EXPLORATION_MAP_HEADER.test(trimmed) ||
        EXPLORATION_MAP_EXPOSITION.test(trimmed) ||
        MAP_CREATURE_TOKENS_HEADER.test(trimmed) ||
        VISUAL_REGISTRY_HEADER.test(trimmed) ||
        ROOM_EXITS_HEADER.test(trimmed) ||
        VALIDATED_MOVE_HEADER.test(trimmed) ||
        BLOCKED_MOVE_HEADER.test(trimmed) ||
        AUTHORITATIVE_BEAT_PLAN_HEADER.test(trimmed) ||
        CURRENT_ROOM_HEADER.test(trimmed) ||
        COMPASS_NAV_HEADER.test(trimmed)
    );
}

function isInternalLeakLine(trimmed: string): boolean {
    if (PC_JSON_STAT_LINE.test(trimmed)) return true;
    if (/^Passable exits:\s/i.test(trimmed)) return true;
    if (/^Current room:\s/i.test(trimmed)) return true;
    if (MOVEMENT_JSON_LEAK.test(trimmed)) return true;
    if (/^(?:Locations|Connections|Positions|Landmarks|Blocked exits):\s*$/i.test(trimmed)) return true;
    if (COMPASS_EXIT_LINE.test(trimmed)) return true;
    if (COMPASS_NAV_STATUS_LINE.test(trimmed)) return true;
    if (MAP_DUMP_LINE.test(trimmed)) return true;
    if (MAP_ENTITY_TOKEN_LINE.test(trimmed)) return true;
    if (BEAT_PLAN_JSON_LINE.test(trimmed)) return true;
    return /^[\s{}[\],":]*$/.test(trimmed) && /["']?(?:movement|rolls|status)["']?/.test(trimmed);
}

function stripTrailingLeakedLabels(lines: string[]): string[] {
    const out = [...lines];
    while (out.length > 0) {
        const trimmed = out[out.length - 1]!.trim();
        if (!trimmed) {
            out.pop();
            continue;
        }
        if (LEAKED_KIND_LABEL_LINE.test(trimmed)) {
            out.pop();
            continue;
        }
        if (TRAILING_DM_PROMPT_LINE.test(trimmed)) {
            out.pop();
            continue;
        }
        break;
    }
    return out;
}

/** Drop leading dump headers/status lines; keep the first conversational line onward. */
function stripLeadingDumpLines(lines: string[]): string[] {
    let i = 0;
    while (i < lines.length) {
        const trimmed = lines[i]!.trim();
        if (!trimmed) {
            i++;
            continue;
        }
        if (isInternalSectionHeader(lines[i]!) || isInternalLeakLine(trimmed)) {
            i++;
            continue;
        }
        break;
    }
    return lines.slice(i);
}

function stripDumpLinesAfterHeader(lines: string[], headerIndex: number): string[] {
    const kept = lines.slice(0, headerIndex);
    return [...kept, ...stripLeadingDumpLines(lines.slice(headerIndex + 1))];
}

function stripInlineInternalLeak(text: string): string {
    const match = INLINE_INTERNAL_LEAK.exec(text);
    if (!match || match.index === undefined) return text;
    const before = text.slice(0, match.index).trimEnd();
    if (before.length > 0) return before;
    // Entire message started with a dump header (common on OOC map answers). Strip dump
    // lines only; keep any conversational remainder after the mechanical block.
    return stripLeadingDumpLines(splitLines(text)).join('\n').trim();
}

function isDescriptorLine(trimmed: string): boolean {
    if (!SCENE_PROMPT_DESCRIPTOR_LINE.test(trimmed)) return false;
    if (SCENE_PROMPT_LEAK_MARKER.test(trimmed)) return true;
    if (/^pc-\d+\s*\(/i.test(trimmed)) return true;
    return true;
}

function truncateAtInternalSection(lines: string[]): string[] {
    const idx = lines.findIndex(line => isInternalSectionHeader(line));
    if (idx < 0) return lines;
    // Prose before a leaked dump: keep only the prose (dump was appended).
    if (idx > 0) return lines.slice(0, idx);
    // Message starts with a dump header (OOC map answers often do): drop mechanical
    // dump lines but keep conversational explanation that follows.
    return stripDumpLinesAfterHeader(lines, idx);
}

function stripDescriptorLines(lines: string[]): string[] {
    return lines.filter(line => {
        const trimmed = line.trim();
        return !isDescriptorLine(trimmed) && !isInternalLeakLine(trimmed);
    });
}

function stripTopDescriptorBlock(lines: string[]): string[] {
    let idx = 0;
    while (idx < lines.length && lines[idx]!.trim() === '') idx++;
    if (idx >= lines.length) return lines;

    const start = idx;
    let descriptorCount = 0;
    let markerHit = false;
    while (idx < lines.length) {
        const trimmed = lines[idx]!.trim();
        if (!trimmed) break;
        if (!SCENE_PROMPT_DESCRIPTOR_LINE.test(trimmed)) break;
        descriptorCount++;
        if (SCENE_PROMPT_LEAK_MARKER.test(trimmed)) markerHit = true;
        idx++;
    }

    if (descriptorCount >= 2 && markerHit) {
        return [...lines.slice(0, start), ...lines.slice(idx)];
    }
    return lines;
}

/** Remove leaked scene-image descriptors and bookkeeping map blocks from DM prose. */
export function stripLeakedScenePromptForDisplay(text: string): string {
    if (!text.trim()) return text;

    let lines = splitLines(text);
    lines = truncateAtInternalSection(lines);
    let working = stripInlineInternalLeak(lines.join('\n'));
    lines = splitLines(working);
    lines = stripDescriptorLines(lines);
    lines = stripTopDescriptorBlock(lines);
    lines = stripTrailingLeakedLabels(lines);

    return lines
        .join('\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
}
