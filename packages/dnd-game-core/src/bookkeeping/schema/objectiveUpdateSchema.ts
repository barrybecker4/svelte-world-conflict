import { z } from 'zod';
import { optionalString } from './zodHelpers';

const customObjectiveAddSchema = z.object({
    id: z.string(),
    title: z.string(),
    description: z.string()
});

function normalizeObjectiveUpdateIdList(value: unknown): string[] {
    if (value == null) return [];
    if (typeof value === 'string') {
        const trimmed = value.trim();
        return trimmed ? [trimmed] : [];
    }
    if (!Array.isArray(value)) return [];
    return value.map(entry => (typeof entry === 'string' ? entry.trim() : '')).filter(entry => entry.length > 0);
}

function normalizeObjectiveRevealId(value: unknown): string | undefined {
    if (value == null) return undefined;
    if (typeof value === 'string') {
        const trimmed = value.trim();
        return trimmed || undefined;
    }
    if (Array.isArray(value)) {
        return normalizeObjectiveUpdateIdList(value)[0];
    }
    if (typeof value === 'object' && 'id' in value) {
        return normalizeObjectiveRevealId((value as { id: unknown }).id);
    }
    return undefined;
}

/** LLMs often emit boolean, { id }, or numeric shapes for subquestComplete. */
function normalizeSubquestCompleteId(value: unknown): string | undefined {
    if (value == null || typeof value === 'boolean') return undefined;
    if (typeof value === 'number' && Number.isFinite(value)) return String(value);
    if (typeof value === 'string') {
        const trimmed = value.trim();
        return trimmed || undefined;
    }
    if (Array.isArray(value)) {
        return normalizeObjectiveUpdateIdList(value)[0];
    }
    if (typeof value === 'object' && 'id' in value) {
        return normalizeSubquestCompleteId((value as { id: unknown }).id);
    }
    return undefined;
}

/** LLMs often mirror persisted state field names or emit arrays instead of singular ids. */
function normalizeObjectiveUpdateRaw(raw: unknown): unknown {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return raw;
    const source = raw as Record<string, unknown>;
    const next: Record<string, unknown> = { ...source };

    const fromPluralField = normalizeObjectiveUpdateIdList(source.subquestsComplete);
    if (fromPluralField.length > 0 && source.subquestComplete == null) {
        next.subquestComplete = fromPluralField[0];
        if (fromPluralField.length > 1) {
            next.subquestCompleteIds = [
                ...normalizeObjectiveUpdateIdList(source.subquestCompleteIds),
                ...fromPluralField.slice(1)
            ];
        }
        delete next.subquestsComplete;
    }

    if ('subquestComplete' in source) {
        if (Array.isArray(source.subquestComplete)) {
            const fromSingularArray = normalizeObjectiveUpdateIdList(source.subquestComplete);
            if (fromSingularArray.length > 0) {
                next.subquestComplete = fromSingularArray[0];
                next.subquestCompleteIds = [
                    ...normalizeObjectiveUpdateIdList(source.subquestCompleteIds),
                    ...fromSingularArray.slice(1)
                ];
            } else {
                delete next.subquestComplete;
            }
        } else {
            const id = normalizeSubquestCompleteId(source.subquestComplete);
            if (id) next.subquestComplete = id;
            else delete next.subquestComplete;
        }
    }

    if ('objectiveReveal' in source) {
        if (Array.isArray(source.objectiveReveal)) {
            const ids = normalizeObjectiveUpdateIdList(source.objectiveReveal);
            if (ids.length > 0) {
                next.objectiveReveal = ids[0];
                next.objectiveRevealIds = [
                    ...normalizeObjectiveUpdateIdList(source.objectiveRevealIds),
                    ...ids.slice(1)
                ];
            } else {
                delete next.objectiveReveal;
            }
        } else {
            const id = normalizeObjectiveRevealId(source.objectiveReveal);
            if (id) next.objectiveReveal = id;
            else delete next.objectiveReveal;
        }
    }

    return next;
}

export const objectiveUpdateSchema = z.preprocess(
    normalizeObjectiveUpdateRaw,
    z.object({
        primaryComplete: z
            .boolean()
            .nullish()
            .transform(v => v ?? undefined),
        subquestComplete: optionalString,
        subquestCompleteIds: z
            .array(z.string())
            .nullish()
            .transform(v => v ?? undefined),
        objectiveReveal: optionalString,
        objectiveRevealIds: z
            .array(z.string())
            .nullish()
            .transform(v => v ?? undefined),
        customObjectivesAdd: z
            .array(customObjectiveAddSchema)
            .nullish()
            .transform(v => v ?? undefined),
        scenarioFailed: z
            .boolean()
            .nullish()
            .transform(v => v ?? undefined),
        failureConditionId: optionalString
    })
);
