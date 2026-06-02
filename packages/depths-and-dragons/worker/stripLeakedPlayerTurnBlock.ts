import type { CharacterSheet, ChatMessage } from '@dnd/game-core/types';
import { isFormattedTurnLine } from '@dnd/game-core/display/formattedTurnPatterns';
import { stripSuggestedCourseOfAction } from '@dnd/game-core/display/stripSuggestedCourseOfAction';
import { formatChatMessageForLlm } from './formatChatForLlm';

const TURN_PROMPT_LINE = /^\[[^\]]+\/\s*action\]\s*What do you do next\?\s*$/gm;
const LEAKED_PROMPT_LINE = /^(PLAYER TURN\(S\):|RELEVANT RULES:|RECENT CHAT:)\s*$/;
const PROMPT_LEAK_MARKER = /RELEVANT RULES:|RECENT CHAT:|PLAYER TURN\(S\):/;
const MIN_NARRATION_CHARS = 24;

function echoLinesForBatch(
    userBatch: ChatMessage[],
    sheets: Record<string, CharacterSheet>
): string[] {
    return userBatch
        .filter((m) => typeof m.authorSlot === 'number')
        .map((m) => formatChatMessageForLlm(m, sheets).trim());
}

function removePromptHeaderLines(text: string): string {
    return text
        .split('\n')
        .filter((line) => !LEAKED_PROMPT_LINE.test(line.trim()))
        .join('\n')
        .replace(TURN_PROMPT_LINE, '')
        .trimEnd();
}

function removeEchoLines(text: string, echoLines: string[], userBatch?: ChatMessage[]): string {
    const actionTexts =
        userBatch
            ?.filter((m) => typeof m.authorSlot === 'number')
            .map((m) => m.text.trim())
            .filter(Boolean) ?? [];

    return text
        .split('\n')
        .filter((line) => {
            const t = line.trim();
            if (!t) return true;
            if (LEAKED_PROMPT_LINE.test(t)) return false;
            if (echoLines.includes(t)) return false;
            if (isFormattedTurnLine(t) && actionTexts.some((a) => t.includes(a))) {
                return false;
            }
            return true;
        })
        .join('\n')
        .trimEnd();
}

/** Skip echoed turn lines at the start of a tail segment. */
function skipLeadingEchoTurnLines(
    text: string,
    echoLines: string[],
    userBatch?: ChatMessage[]
): string {
    const lines = text.split('\n');
    let start = 0;
    const actionTexts =
        userBatch
            ?.filter((m) => typeof m.authorSlot === 'number')
            .map((m) => m.text.trim())
            .filter(Boolean) ?? [];

    while (start < lines.length) {
        const t = lines[start]!.trim();
        if (!t) {
            start++;
            continue;
        }
        if (LEAKED_PROMPT_LINE.test(t)) {
            start++;
            continue;
        }
        if (echoLines.includes(t)) {
            start++;
            continue;
        }
        if (isFormattedTurnLine(t) && actionTexts.some((a) => t.includes(a))) {
            start++;
            continue;
        }
        break;
    }
    return lines.slice(start).join('\n').trim();
}

/**
 * Models often echo the full user prompt, then append real narration at the end.
 */
export function extractNarrationAfterPromptEcho(
    raw: string,
    userBatch?: ChatMessage[],
    sheets?: Record<string, CharacterSheet>
): string {
    if (!userBatch?.length || !sheets) return '';

    const echoLines = echoLinesForBatch(userBatch, sheets);
    let tailStart = -1;
    for (const line of echoLines) {
        const idx = raw.lastIndexOf(line);
        if (idx >= 0) tailStart = Math.max(tailStart, idx + line.length);
    }

    if (tailStart < 0) {
        for (const action of userBatch) {
            if (typeof action.authorSlot !== 'number') continue;
            const snippet = action.text.trim();
            if (!snippet) continue;
            const idx = raw.lastIndexOf(snippet);
            if (idx >= 0) tailStart = Math.max(tailStart, idx + snippet.length);
        }
    }

    if (tailStart < 0) {
        const turnsIdx = raw.lastIndexOf('PLAYER TURN(S):');
        if (turnsIdx < 0) return '';
        tailStart = turnsIdx + 'PLAYER TURN(S):'.length;
    }

    let tail = raw.slice(tailStart).replace(/^\s*\n+/, '');
    tail = skipLeadingEchoTurnLines(tail, echoLines, userBatch);
    tail = removePromptHeaderLines(tail);
    tail = removeEchoLines(tail, echoLines, userBatch);

    if (PROMPT_LEAK_MARKER.test(tail)) {
        const nested = extractNarrationAfterPromptEcho(tail, userBatch, sheets);
        if (nested.length >= MIN_NARRATION_CHARS) return nested;
    }

    return tail.trim();
}

/**
 * Some models echo the PLAYER TURN(S) block from the user prompt into narration.
 */
export function stripLeakedPlayerTurnBlock(
    narrative: string,
    userBatch?: ChatMessage[],
    sheets?: Record<string, CharacterSheet>
): string {
    const trimmed = narrative.trim();
    const echoLines =
        userBatch?.length && sheets ? echoLinesForBatch(userBatch, sheets) : [];

    if (PROMPT_LEAK_MARKER.test(trimmed)) {
        const tail = extractNarrationAfterPromptEcho(trimmed, userBatch, sheets);
        if (tail.length >= MIN_NARRATION_CHARS) {
            return tail;
        }
    }

    let cleaned = trimmed;
    const marker = cleaned.indexOf('PLAYER TURN(S):');
    if (marker > 0) {
        const before = cleaned.slice(0, marker).trimEnd();
        if (before.length >= MIN_NARRATION_CHARS && !PROMPT_LEAK_MARKER.test(before)) {
            cleaned = before;
        }
    }

    cleaned = removeEchoLines(cleaned, echoLines, userBatch);
    cleaned = removePromptHeaderLines(cleaned);

    if (cleaned.length < MIN_NARRATION_CHARS && trimmed.length >= MIN_NARRATION_CHARS) {
        const tail = extractNarrationAfterPromptEcho(trimmed, userBatch, sheets);
        if (tail.length > cleaned.length) cleaned = tail;
    }

    while (cleaned.endsWith('\n\n\n')) {
        cleaned = cleaned.slice(0, -1);
    }
    cleaned = stripSuggestedCourseOfAction(cleaned, echoLines);
    return cleaned.trim();
}
