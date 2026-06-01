import { z } from 'zod';
import { MAX_ROLLS_PER_TURN } from './dice';
import type { RollPlan } from './resolveRolls';

const ABILITY_KEYS = ['STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA'] as const;

const coerceNumber = z.union([z.number(), z.string()]).transform((v) => {
    if (typeof v === 'number') return v;
    const n = Number.parseInt(String(v).trim(), 10);
    return Number.isFinite(n) ? n : 0;
});

const plannedRollSchema = z.object({
    id: z.string(),
    label: z.string(),
    kind: z.enum(['attack', 'save', 'check', 'damage']),
    sheetId: z.union([z.string(), z.number()]).transform(String).optional(),
    ability: z
        .string()
        .optional()
        .transform((s) => {
            if (!s) return undefined;
            const key = s.trim().toUpperCase();
            return (ABILITY_KEYS as readonly string[]).includes(key)
                ? (key as (typeof ABILITY_KEYS)[number])
                : undefined;
        }),
    modifier: coerceNumber.optional(),
    vsAc: coerceNumber.optional(),
    dc: coerceNumber.optional(),
    expression: z.string().optional(),
    onlyIfRollId: z.string().optional()
});

export const rollPlanSchema = z.object({
    rolls: z.array(plannedRollSchema).max(MAX_ROLLS_PER_TURN)
});

export function rollPlanParseFailureReason(raw: unknown): string {
    const result = rollPlanSchema.safeParse(raw);
    if (result.success) return '';
    return result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
}

export function parseRollPlan(raw: unknown): RollPlan | null {
    const result = rollPlanSchema.safeParse(raw);
    return result.success ? result.data : null;
}
