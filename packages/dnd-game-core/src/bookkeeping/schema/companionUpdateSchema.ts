import { z } from 'zod';
import { optionalString } from './zodHelpers';

const companionRecruitSchema = z.object({
    id: z.string().min(1),
    name: z.string().min(1),
    roleHint: optionalString
});

const companionRevealFactsSchema = z.object({
    id: z.string().min(1),
    facts: z.array(z.string().min(1)).min(1)
});

export const companionUpdateSchema = z.object({
    recruit: z.array(companionRecruitSchema).optional(),
    dismiss: z.array(z.string().min(1)).optional(),
    death: z.array(z.string().min(1)).optional(),
    revealFacts: z.array(companionRevealFactsSchema).optional()
});

export type CompanionUpdate = z.infer<typeof companionUpdateSchema>;
