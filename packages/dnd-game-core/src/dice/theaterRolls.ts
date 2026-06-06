import type { CharacterSheet } from '../character/types';
import type { PlannedRoll, ResolvedRoll, RollKind } from './resolveRolls';

export type TheaterRollFlair = 'crit' | 'fumble';

export interface TheaterRollEntry {
    id: string;
    label: string;
    kind: RollKind;
    natural?: number;
    modifier: number;
    total: number;
    expression?: string;
    hit?: boolean;
    success?: boolean;
    skipped?: boolean;
    actorSheetId?: string;
    actorName: string;
    targetSheetId?: string;
    targetName?: string;
    flair?: TheaterRollFlair;
}

export interface TheaterRollBatch {
    t: number;
    threadId: string;
    entries: TheaterRollEntry[];
}

export interface RollTheaterState {
    batches: TheaterRollBatch[];
}

export const MAX_THEATER_BATCHES = 12;

const NAT_SUFFIX_RE = /\s*\(nat (20|1)\)$/;

function stripNatSuffix(label: string): string {
    return label.replace(NAT_SUFFIX_RE, '');
}

function flairForD20(kind: RollKind, natural?: number): TheaterRollFlair | undefined {
    if (kind === 'damage' || natural === undefined) return undefined;
    if (natural === 20) return 'crit';
    if (natural === 1) return 'fumble';
    return undefined;
}

function actorFromPlanned(
    planned: PlannedRoll,
    sheets: Record<string, CharacterSheet>,
    plannedById: Map<string, PlannedRoll>
): { actorSheetId?: string; actorName: string } {
    if (planned.kind === 'damage') {
        if (planned.onlyIfRollId) {
            const prereq = plannedById.get(planned.onlyIfRollId);
            if (prereq) {
                if (prereq.sheetId && sheets[prereq.sheetId]) {
                    return {
                        actorSheetId: prereq.sheetId,
                        actorName: sheets[prereq.sheetId]!.name
                    };
                }
                return { actorName: stripNatSuffix(prereq.label) };
            }
        }
        return { actorName: planned.label.replace(/\s+damage$/i, '') };
    }

    if (planned.sheetId && sheets[planned.sheetId]) {
        return { actorSheetId: planned.sheetId, actorName: sheets[planned.sheetId]!.name };
    }
    return { actorName: stripNatSuffix(planned.label) };
}

function targetFromPlanned(
    planned: PlannedRoll,
    sheets: Record<string, CharacterSheet>
): { targetSheetId?: string; targetName?: string } {
    if (planned.kind === 'damage' && planned.sheetId && sheets[planned.sheetId]) {
        return { targetSheetId: planned.sheetId, targetName: sheets[planned.sheetId]!.name };
    }
    return {};
}

export function buildTheaterRolls(
    planned: PlannedRoll[],
    resolved: ResolvedRoll[],
    sheets: Record<string, CharacterSheet>
): TheaterRollEntry[] {
    const plannedById = new Map(planned.map((p) => [p.id, p]));

    return resolved.map((r) => {
        const plan = plannedById.get(r.id);
        const actor = plan
            ? actorFromPlanned(plan, sheets, plannedById)
            : { actorName: stripNatSuffix(r.label) };
        const target = plan ? targetFromPlanned(plan, sheets) : {};

        return {
            id: r.id,
            label: stripNatSuffix(r.label),
            kind: r.kind,
            natural: r.natural,
            modifier: r.modifier,
            total: r.total,
            expression: r.expression,
            hit: r.hit,
            success: r.success,
            skipped: r.skipped,
            ...actor,
            ...target,
            flair: flairForD20(r.kind, r.natural)
        };
    });
}

export function buildTheaterRollBatch(
    planned: PlannedRoll[],
    resolved: ResolvedRoll[],
    sheets: Record<string, CharacterSheet>,
    threadId: string,
    t = Date.now()
): TheaterRollBatch {
    return {
        t,
        threadId,
        entries: buildTheaterRolls(planned, resolved, sheets)
    };
}

export function appendTheaterBatch(
    state: RollTheaterState | undefined,
    batch: TheaterRollBatch,
    maxBatches = MAX_THEATER_BATCHES
): RollTheaterState {
    const batches = [...(state?.batches ?? []), batch];
    if (batches.length > maxBatches) {
        return { batches: batches.slice(-maxBatches) };
    }
    return { batches };
}
