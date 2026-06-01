import { z } from 'zod';
import { rollPlanSchema } from '../dice/rollPlanSchema';
import { mapDoorStateSchema } from '../bookkeeping/bookkeeping';
import type { MapDirection } from '../map/mapDirections';

const coerceNumber = z.union([z.number(), z.string()]).transform((v) => {
    if (typeof v === 'number') return v;
    const n = Number.parseInt(String(v).trim(), 10);
    return Number.isFinite(n) ? n : 0;
});

const mapDirectionSchema = z
    .string()
    .transform((s) => s.toLowerCase().trim())
    .pipe(z.enum(['n', 's', 'e', 'w', 'north', 'south', 'east', 'west']))
    .transform((s): MapDirection => {
        if (s === 'north') return 'n';
        if (s === 'south') return 's';
        if (s === 'east') return 'e';
        return 'w';
    });

export const movementNoneSchema = z.object({
    status: z.literal('none')
});

export const movementIntentSchema = z.object({
    slots: z
        .union([z.array(z.string()), z.array(z.number())])
        .transform((a) => a.map(String))
        .optional(),
    steps: z.array(mapDirectionSchema).optional(),
    destinationRoomId: z.string().optional(),
    levelTransition: z
        .object({
            kind: z.enum(['ascend', 'descend', 'town', 'custom']).optional(),
            toLevelId: z.string().optional(),
            toRoomId: z.string().optional()
        })
        .optional()
});

export const movementSchema = z.union([movementNoneSchema, movementIntentSchema]);

export const partySplitGroupSchema = z.object({
    sheetIds: z
        .union([z.array(z.string()), z.array(z.number())])
        .transform((a) => a.map(String)),
    actionText: z.string().optional()
});

export const partyLayoutSchema = z.object({
    regroup: z.boolean().optional(),
    split: z
        .object({
            groups: z.array(partySplitGroupSchema).min(2)
        })
        .optional()
});

export const spellCastSchema = z.object({
    sheetId: z.union([z.string(), z.number()]).transform(String),
    spellLevel: coerceNumber
});

export const playerBeatPlanSchema = z.object({
    movement: movementSchema.default({ status: 'none' }),
    rolls: rollPlanSchema.shape.rolls.default([]),
    partyLayout: partyLayoutSchema.optional(),
    spellCasts: z.array(spellCastSchema).optional(),
    doorStates: z.array(mapDoorStateSchema).optional(),
    defeatedEntities: z.array(z.string()).optional()
});

export type MovementNone = z.infer<typeof movementNoneSchema>;
export type MovementIntent = z.infer<typeof movementIntentSchema>;
export type PlayerBeatPlanMovement = z.infer<typeof movementSchema>;
export type PartyLayoutIntent = z.infer<typeof partyLayoutSchema>;
export type PlayerBeatPlan = z.infer<typeof playerBeatPlanSchema>;

export function isMovementNone(m: PlayerBeatPlanMovement): m is MovementNone {
    return 'status' in m && m.status === 'none';
}

/** True when beat plan movement has no steps, destination, or level transition. */
export function isEffectivelyNoMovement(m: PlayerBeatPlanMovement): boolean {
    if (isMovementNone(m)) return true;
    if ('steps' in m && (m.steps?.length ?? 0) > 0) return false;
    if (m.destinationRoomId?.trim()) return false;
    const lt = m.levelTransition;
    if (lt?.toRoomId?.trim() || lt?.toLevelId?.trim()) return false;
    return true;
}

export function emptyBeatPlan(): PlayerBeatPlan {
    return { movement: { status: 'none' }, rolls: [] };
}

function unwrapBeatPlanRoot(raw: unknown): unknown {
    if (raw == null || typeof raw !== 'object' || Array.isArray(raw)) return raw;
    const o = raw as Record<string, unknown>;
    if (o.movement != null || Array.isArray(o.rolls)) return raw;
    for (const key of ['beatPlan', 'plan', 'response', 'result', 'output', 'data'] as const) {
        if (o[key] != null) return unwrapBeatPlanRoot(o[key]);
    }
    return raw;
}

export function beatPlanParseFailureReason(raw: unknown): string {
    const result = playerBeatPlanSchema.safeParse(unwrapBeatPlanRoot(raw));
    if (result.success) return '';
    return result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
}

export function parsePlayerBeatPlan(raw: unknown): PlayerBeatPlan | null {
    const result = playerBeatPlanSchema.safeParse(unwrapBeatPlanRoot(raw));
    return result.success ? result.data : null;
}

export function formatBeatPlanForPrompt(plan: PlayerBeatPlan): string {
    return JSON.stringify(plan, null, 2);
}
