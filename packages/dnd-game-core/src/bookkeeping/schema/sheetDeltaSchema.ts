import { z } from 'zod';
import { coerceNumber, idListSchema } from './zodHelpers';

const spellAddEntry = z.object({
    id: z.string(),
    name: z.string(),
    level: coerceNumber,
    prepared: z.boolean().optional()
});

export const sheetDeltaSchema = z.object({
    sheetId: z.union([z.string(), z.number()]).transform(String),
    hp: z
        .object({
            current: coerceNumber.optional(),
            max: coerceNumber.optional()
        })
        .optional(),
    inventoryAdd: z.array(z.object({ id: z.string(), name: z.string(), quantity: z.number().optional() })).optional(),
    inventoryRemove: idListSchema.optional(),
    conditionAdd: z.array(z.string()).optional(),
    conditionRemove: idListSchema.optional(),
    level: coerceNumber.optional(),
    xp: coerceNumber.optional(),
    xpAdd: coerceNumber.optional(),
    gold: coerceNumber.optional(),
    goldAdd: coerceNumber.optional(),
    silver: coerceNumber.optional(),
    silverAdd: coerceNumber.optional(),
    notesAppend: z.string().optional(),
    spellSlotUse: z
        .object({ level: coerceNumber, count: coerceNumber.optional() })
        .nullish()
        .transform((v) => v ?? undefined),
    longRest: z.boolean().optional(),
    spellAdd: z.array(spellAddEntry).optional(),
    spellRemove: idListSchema.optional(),
    languageAdd: z.array(z.string()).optional(),
    languageRemove: idListSchema.optional(),
    featureAdd: z.array(z.string()).optional(),
    featureRemove: idListSchema.optional(),
    abilityAdd: z
        .object({
            STR: coerceNumber.optional(),
            DEX: coerceNumber.optional(),
            CON: coerceNumber.optional(),
            INT: coerceNumber.optional(),
            WIS: coerceNumber.optional(),
            CHA: coerceNumber.optional()
        })
        .optional(),
    hpGainMode: z.enum(['average', 'roll']).optional()
});

export type SheetDelta = z.infer<typeof sheetDeltaSchema>;
