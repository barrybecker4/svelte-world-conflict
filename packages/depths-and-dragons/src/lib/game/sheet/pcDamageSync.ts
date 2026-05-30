import type { BookkeepingDiff } from '../bookkeeping/bookkeeping';
import type { PlannedRoll, ResolvedRoll } from '../dice/resolveRolls';
import type { GameDifficulty } from '../difficulty';
import type { GameRecord } from '../types';
import type { PlayerBeatPlan } from '../turn/playerBeatPlan';
import { resolveSheetKey } from './sheetKeys';

export interface PcDamageSyncOptions {
    difficulty: GameDifficulty;
}

/**
 * PC taking damage: explicit sheetId on the damage roll, or a unique PC whose AC matches
 * the enemy attack's vsAc when damage is gated by onlyIfRollId.
 */
export function resolvePcDamageTargetSheetKey(
    sheets: GameRecord['dnd']['sheets'],
    planned: PlannedRoll,
    plannedById: Map<string, PlannedRoll>
): string | null {
    if (planned.sheetId) {
        return resolveSheetKey(sheets, planned.sheetId) ?? null;
    }
    if (!planned.onlyIfRollId) return null;
    const prereq = plannedById.get(planned.onlyIfRollId);
    if (!prereq || prereq.kind !== 'attack' || prereq.sheetId != null) return null;
    const vsAc = prereq.vsAc;
    if (vsAc === undefined) return null;
    const matches: string[] = [];
    for (const [key, sheet] of Object.entries(sheets)) {
        if (sheet.ac !== vsAc) continue;
        const resolved = resolveSheetKey(sheets, key) ?? key;
        if (!matches.includes(resolved)) matches.push(resolved);
    }
    return matches.length === 1 ? matches[0]! : null;
}

function damagePrereqAllows(
    plannedById: Map<string, { onlyIfRollId?: string }>,
    resolvedById: Map<string, ResolvedRoll>,
    damageRollId: string
): boolean {
    const planned = plannedById.get(damageRollId);
    if (!planned?.onlyIfRollId) return true;
    const prereq = resolvedById.get(planned.onlyIfRollId);
    if (!prereq || prereq.skipped) return false;
    if (prereq.kind === 'attack' && prereq.hit === false) return false;
    if ((prereq.kind === 'save' || prereq.kind === 'check') && prereq.success === true) {
        return false;
    }
    return true;
}

function mergeHpDelta(
    diff: BookkeepingDiff,
    sheets: GameRecord['dnd']['sheets'],
    sheetKey: string,
    newCurrent: number
): BookkeepingDiff {
    const deltas = [...(diff.deltas ?? [])];
    const idx = deltas.findIndex((d) => resolveSheetKey(sheets, d.sheetId) === sheetKey);
    if (idx >= 0) {
        const existing = deltas[idx]!;
        deltas[idx] = {
            ...existing,
            hp: { ...existing.hp, current: newCurrent }
        };
    } else {
        deltas.push({ sheetId: sheetKey, hp: { current: newCurrent } });
    }
    return { ...diff, deltas };
}

/**
 * Apply PC HP loss from structured damage rolls (medium/hard). Server-authoritative over LLM omission.
 */
export function mergePcDamageIntoBookkeepingDiff(
    diff: BookkeepingDiff,
    game: GameRecord,
    beatPlan: PlayerBeatPlan,
    resolvedRolls: ResolvedRoll[],
    options: PcDamageSyncOptions
): { diff: BookkeepingDiff; appliedSheetIds: string[] } {
    if (beatPlan.rolls.length === 0 || resolvedRolls.length === 0) {
        return { diff, appliedSheetIds: [] };
    }

    const sheets = game.dnd.sheets;
    const plannedById = new Map(beatPlan.rolls.map((r) => [r.id, r]));
    const resolvedById = new Map(resolvedRolls.map((r) => [r.id, r]));

    const damageBySheet = new Map<string, number>();
    for (const resolved of resolvedRolls) {
        if (resolved.kind !== 'damage' || resolved.skipped || resolved.total <= 0) continue;
        const planned = plannedById.get(resolved.id);
        if (!planned) continue;
        if (!damagePrereqAllows(plannedById, resolvedById, resolved.id)) continue;

        const sheetKey = resolvePcDamageTargetSheetKey(sheets, planned, plannedById);
        if (!sheetKey) continue;
        damageBySheet.set(sheetKey, (damageBySheet.get(sheetKey) ?? 0) + resolved.total);
    }

    if (damageBySheet.size === 0) return { diff, appliedSheetIds: [] };

    let next = diff;
    const appliedSheetIds: string[] = [];
    for (const [sheetKey, damage] of damageBySheet) {
        const sheet = sheets[sheetKey];
        if (!sheet) continue;
        const newCurrent = Math.max(0, sheet.hp.current - damage);
        next = mergeHpDelta(next, sheets, sheetKey, newCurrent);
        appliedSheetIds.push(sheetKey);
    }

    return { diff: next, appliedSheetIds };
}
