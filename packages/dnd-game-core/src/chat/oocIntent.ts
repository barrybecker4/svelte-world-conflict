import { z } from 'zod';
import { normalizeWwikSkill, WWIK_SKILLS } from '../dice/skills';

const wwikSkillSchema = z
    .string()
    .transform((s) => normalizeWwikSkill(s))
    .pipe(z.enum(WWIK_SKILLS));

export const wwikOocIntentSchema = z.object({
    type: z.literal('wwik'),
    skill: wwikSkillSchema,
    topic: z
        .string()
        .optional()
        .transform((s) => {
            const trimmed = s?.trim();
            return trimmed ? trimmed : undefined;
        })
});

export const oocIntentSchema = z.discriminatedUnion('type', [wwikOocIntentSchema]);

export type WwikOocIntent = z.infer<typeof wwikOocIntentSchema>;
export type OocIntent = z.infer<typeof oocIntentSchema>;

export function parseOocIntent(raw: unknown): OocIntent | undefined {
    const parsed = oocIntentSchema.safeParse(raw);
    return parsed.success ? parsed.data : undefined;
}

export function wwikIntentFromBatch(
    messages: { oocIntent?: OocIntent }[]
): WwikOocIntent | undefined {
    for (const message of messages) {
        if (message.oocIntent?.type === 'wwik') return message.oocIntent;
    }
    return undefined;
}
