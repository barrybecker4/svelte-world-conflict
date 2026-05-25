import type { BookkeepingDiff, SheetDelta } from './bookkeeping';
import type { CharacterSheet, ChatMessage } from '../types';
import { xpThresholdForLevel } from '../sheet/xpProgress';

const OOC_SHEET_UPDATE_REQUEST =
    /\b(?:update|sync|refresh|fix|correct)\b[^.\n]{0,100}\b(?:character\s+)?sheet\b/i;

const OOC_LEVEL_UP_REQUEST =
    /\b(?:level\s+up|advance\s+to\s+level|take\s+a\s+level|gain\s+a\s+level)\b/i;

function oocRequestsSheetSync(playerTurns: string): boolean {
    const text = playerTurns.trim();
    if (!text) return false;
    return OOC_SHEET_UPDATE_REQUEST.test(text) || OOC_LEVEL_UP_REQUEST.test(text);
}

function sheetIdsFromPlayerBatch(messages: ChatMessage[]): string[] {
    const ids: string[] = [];
    for (const m of messages) {
        if (m.authorSlot === 'DM') continue;
        const slot = String(m.authorSlot);
        if (!ids.includes(slot)) ids.push(slot);
    }
    return ids;
}

function narrativeTargetsSheet(name: string, narrative: string): boolean {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`\\b${escaped}\\b`, 'i').test(narrative);
}

function resolveRepairSheetIds(
    messages: ChatMessage[],
    sheets: Record<string, CharacterSheet>,
    narrative: string
): string[] {
    const fromBatch = sheetIdsFromPlayerBatch(messages);
    if (fromBatch.length === 1) return fromBatch;

    const named: string[] = [];
    for (const [key, sheet] of Object.entries(sheets)) {
        if (narrativeTargetsSheet(sheet.name, narrative)) named.push(key);
    }
    if (named.length === 1) return named;
    if (fromBatch.length > 0) return fromBatch;
    return named;
}

export interface InferredSheetMechanics {
    level?: number;
    hpMax?: number;
    xp?: number;
    xpAdd?: number;
}

export function inferSheetMechanicsFromNarrative(
    narrative: string,
    sheet?: CharacterSheet
): InferredSheetMechanics {
    const text = narrative.trim();
    if (!text) return {};

    const result: InferredSheetMechanics = {};

    const levelPatterns = [
        /\blevel\s+has\s+been\s+updated\s+to\s+level\s+(\d+)\b/i,
        /\bupdated\s+to\s+level\s+(\d+)\b/i,
        /\bnow\s+level\s+(\d+)\b/i,
        /\bLevel:\s*(\d+)\b/,
        /\breached\s+level\s+(\d+)\b/i,
        /\badvance(?:s|d)?\s+to\s+level\s+(\d+)\b/i
    ];
    for (const pattern of levelPatterns) {
        const match = text.match(pattern);
        if (match) {
            const level = Number.parseInt(match[1]!, 10);
            if (level >= 1 && level <= 20) {
                result.level = level;
                break;
            }
        }
    }

    const hpRange = text.match(
        /\b(?:hit\s+points?|hp)\b[^.\n]{0,120}\bfrom\s+(\d+)\s+to\s+(\d+)\b/i
    );
    if (hpRange) {
        const max = Number.parseInt(hpRange[2]!, 10);
        if (max >= 1) result.hpMax = max;
    } else {
        const hpMaxMention = text.match(
            /\bmaximum\s+hit\s+point(?:\s+value)?\s+(?:increased\s+)?(?:to\s+)?(\d+)\b/i
        );
        if (hpMaxMention) {
            const max = Number.parseInt(hpMaxMention[1]!, 10);
            if (max >= 1) result.hpMax = max;
        }
    }

    const hpSlash = text.match(/\bHP\s+(\d+)\s*\/\s*(\d+)\b/i);
    if (hpSlash) {
        const max = Number.parseInt(hpSlash[2]!, 10);
        if (max >= 1) result.hpMax = max;
    }

    const xpAddMatch = text.match(/\b(?:gain|earn|receive|award)(?:s|ed|ing)?\s+(\d+)\s*(?:experience|xp)\b/i);
    if (xpAddMatch) {
        result.xpAdd = Number.parseInt(xpAddMatch[1]!, 10);
    }

    const xpTotalMatch = text.match(/\b(?:total\s+)?(?:experience|xp)\s*(?:is|now|at|:)\s*(\d+)\b/i);
    if (xpTotalMatch) {
        result.xp = Number.parseInt(xpTotalMatch[1]!, 10);
    }

    if (result.level !== undefined && sheet && result.xp === undefined && result.xpAdd === undefined) {
        const threshold = xpThresholdForLevel(result.level);
        if ((sheet.xp ?? 0) < threshold) {
            result.xp = threshold;
        }
    }

    return result;
}

function mergeInferredIntoDelta(
    existing: SheetDelta | undefined,
    sheetId: string,
    inferred: InferredSheetMechanics,
    sheet: CharacterSheet
): SheetDelta {
    const delta: SheetDelta = existing ? { ...existing, sheetId } : { sheetId };

    if (inferred.level !== undefined && inferred.level > sheet.level) {
        delta.level = inferred.level;
    }

    if (inferred.xpAdd !== undefined) {
        delta.xpAdd = (delta.xpAdd ?? 0) + inferred.xpAdd;
    }
    if (inferred.xp !== undefined) {
        const currentXp = sheet.xp ?? 0;
        if (inferred.xp > currentXp) delta.xp = inferred.xp;
    }

    if (inferred.hpMax !== undefined && inferred.hpMax !== sheet.hp.max) {
        const oldMax = sheet.hp.max;
        const newMax = inferred.hpMax;
        const gain = newMax - oldMax;
        let current = sheet.hp.current;
        if (gain > 0) {
            current =
                sheet.hp.current >= oldMax
                    ? newMax
                    : Math.min(newMax, sheet.hp.current + gain);
        } else {
            current = Math.min(current, newMax);
        }
        delta.hp = { ...delta.hp, max: newMax, current };
    }

    return delta;
}

function deltaHasSheetMechanics(delta: SheetDelta): boolean {
    return (
        delta.level !== undefined ||
        delta.xp !== undefined ||
        delta.xpAdd !== undefined ||
        delta.hp?.current !== undefined ||
        delta.hp?.max !== undefined
    );
}

function sheetAlreadyHasMechanicsDelta(deltas: SheetDelta[], sheetId: string): boolean {
    const existing = deltas.find((d) => d.sheetId === sheetId);
    if (!existing) return false;
    return deltaHasSheetMechanics(existing);
}

export interface SheetRepairOptions {
    playerTurns?: string;
    oocOnlyBeat?: boolean;
    playerMessages?: ChatMessage[];
}

export function repairMissingSheetDeltas(
    diff: BookkeepingDiff,
    narrative: string,
    sheets: Record<string, CharacterSheet>,
    options?: SheetRepairOptions
): BookkeepingDiff {
    const oocSync =
        options?.oocOnlyBeat &&
        options.playerTurns?.trim() &&
        oocRequestsSheetSync(options.playerTurns);

    const narrativeProbe = inferSheetMechanicsFromNarrative(narrative);
    if (
        !oocSync &&
        narrativeProbe.level === undefined &&
        narrativeProbe.hpMax === undefined &&
        narrativeProbe.xp === undefined &&
        narrativeProbe.xpAdd === undefined
    ) {
        return diff;
    }

    const targetIds = resolveRepairSheetIds(
        options?.playerMessages ?? [],
        sheets,
        narrative
    );
    if (targetIds.length === 0) return diff;

    const deltas = [...diff.deltas];
    let changed = false;

    for (const sheetId of targetIds) {
        const sheet = sheets[sheetId];
        if (!sheet) continue;
        if (sheetAlreadyHasMechanicsDelta(deltas, sheetId)) continue;

        const inferred = inferSheetMechanicsFromNarrative(narrative, sheet);
        if (
            inferred.level === undefined &&
            inferred.hpMax === undefined &&
            inferred.xp === undefined &&
            inferred.xpAdd === undefined
        ) {
            continue;
        }

        const idx = deltas.findIndex((d) => d.sheetId === sheetId);
        const merged = mergeInferredIntoDelta(idx >= 0 ? deltas[idx] : undefined, sheetId, inferred, sheet);
        if (!deltaHasSheetMechanics(merged)) continue;

        if (idx >= 0) deltas[idx] = merged;
        else deltas.push(merged);
        changed = true;
    }

    return changed ? { ...diff, deltas } : diff;
}
