import { z } from 'zod';
import { coerceNumber } from './zodHelpers';

const forceQualitySchema = z.enum(['rabble', 'militia', 'trained', 'elite']);
const forceMoraleSchema = z.enum(['breaking', 'shaken', 'steady', 'eager']);

const forceCreateSchema = z.object({
    id: z.string().min(1),
    label: z.string().min(1),
    count: coerceNumber,
    quality: forceQualitySchema.optional(),
    morale: forceMoraleSchema.optional()
});

const forceAdjustCountSchema = z.object({
    id: z.string().min(1),
    delta: coerceNumber
});

const forceCasualtiesSchema = z.object({
    id: z.string().min(1),
    lost: coerceNumber
});

const forceSetMoraleSchema = z.object({
    id: z.string().min(1),
    morale: forceMoraleSchema
});

const forceRevealFactsSchema = z.object({
    id: z.string().min(1),
    facts: z.array(z.string().min(1)).min(1)
});

export const forceUpdateSchema = z.object({
    create: z.array(forceCreateSchema).optional(),
    adjustCount: z.array(forceAdjustCountSchema).optional(),
    casualties: z.array(forceCasualtiesSchema).optional(),
    setMorale: z.array(forceSetMoraleSchema).optional(),
    disband: z.array(z.string().min(1)).optional(),
    revealFacts: z.array(forceRevealFactsSchema).optional()
});

export type ForceUpdate = z.infer<typeof forceUpdateSchema>;
