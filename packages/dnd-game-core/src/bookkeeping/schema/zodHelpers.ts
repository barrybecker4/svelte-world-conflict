import { z } from 'zod';

/** LLMs often emit null for omitted optional fields; Zod optional() rejects null. */
export const optionalString = z
    .union([z.string(), z.null()])
    .optional()
    .transform((v) => (v == null || v === '' ? undefined : v));

/** Same as optionalString but for object schemas (e.g. mapUpdate.levelTransition). */
export function optionalObject<T extends z.ZodTypeAny>(schema: T) {
    return schema.nullish().transform((v) => v ?? undefined);
}

export const coerceNumber = z.union([z.number(), z.string()]).transform((v) => {
    if (typeof v === 'number') return v;
    const n = Number.parseInt(String(v).trim(), 10);
    return Number.isFinite(n) ? n : 0;
});

/** Optional numeric fields: LLMs often emit null instead of omitting the key. */
export const optionalCoerceNumber = z
    .union([z.number(), z.string(), z.null()])
    .optional()
    .transform((v) => {
        if (v == null || v === '') return undefined;
        if (typeof v === 'number') return Number.isFinite(v) ? v : undefined;
        const n = Number.parseInt(String(v).trim(), 10);
        return Number.isFinite(n) ? n : undefined;
    });

/** LLMs often mirror inventoryAdd shape; accept id strings or { id } objects. */
export const idRefSchema = z.union([
    z.string(),
    z.object({ id: z.string() }).transform((o) => o.id)
]);

export const idListSchema = z.array(idRefSchema);
