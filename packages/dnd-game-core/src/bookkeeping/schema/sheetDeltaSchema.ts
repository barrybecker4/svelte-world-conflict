import { z } from 'zod';
import { coerceNumber, idListSchema, optionalCoerceNumber } from './zodHelpers';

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
            current: optionalCoerceNumber,
            max: optionalCoerceNumber
        })
        .optional(),
    inventoryAdd: z.array(z.object({ id: z.string(), name: z.string(), quantity: z.number().optional() })).optional(),
    inventoryRemove: idListSchema.optional(),
    conditionAdd: z.array(z.string()).optional(),
    conditionRemove: idListSchema.optional(),
    level: optionalCoerceNumber,
    xp: optionalCoerceNumber,
    xpAdd: optionalCoerceNumber,
    gold: optionalCoerceNumber,
    goldAdd: optionalCoerceNumber,
    silver: optionalCoerceNumber,
    silverAdd: optionalCoerceNumber,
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
            STR: optionalCoerceNumber,
            DEX: optionalCoerceNumber,
            CON: optionalCoerceNumber,
            INT: optionalCoerceNumber,
            WIS: optionalCoerceNumber,
            CHA: optionalCoerceNumber
        })
        .optional(),
    hpGainMode: z.enum(['average', 'roll']).optional()
});

export type SheetDelta = z.infer<typeof sheetDeltaSchema>;
