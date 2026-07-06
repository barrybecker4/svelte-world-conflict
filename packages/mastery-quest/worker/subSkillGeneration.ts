import { z } from 'zod';
import type { SubSkill } from '@mastery-quest/game-core/types';
import type { MqWorkerEnv } from './env';
import { createLLMProvider } from './llm/index';
import {
    buildSubSkillGenerationSystem,
    buildSubSkillGenerationUser,
    SUB_SKILL_SCHEMA_HINT
} from './prompts/subSkillGenerationPrompts';
import { mqLog, mqWarn } from './mqLog';

const SubSkillsSchema = z.object({
    subSkills: z
        .array(
            z.object({
                id: z.string(),
                name: z.string(),
                description: z.string(),
                order: z.number().int().min(1)
            })
        )
        .min(3)
        .max(9)
});

function parseSubSkills(raw: unknown): { subSkills: SubSkill[] } | null {
    const result = SubSkillsSchema.safeParse(raw);
    if (!result.success) return null;
    return result.data;
}

export async function generateSubSkills(request: Request, env: MqWorkerEnv): Promise<Response> {
    const body = (await request.json()) as { topic?: string };
    const topic = body.topic?.trim();
    if (!topic) {
        return new Response(JSON.stringify({ error: 'topic required' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json' }
        });
    }

    mqLog('sub-skill-gen', 'generate_start', { topic });
    const provider = createLLMProvider(env);

    try {
        const result = await provider.generateStructured<{ subSkills: SubSkill[] }>({
            system: buildSubSkillGenerationSystem(),
            user: buildSubSkillGenerationUser(topic),
            schemaHint: SUB_SKILL_SCHEMA_HINT,
            parse: parseSubSkills
        });

        mqLog('sub-skill-gen', 'generate_ok', { count: result.subSkills.length, topic });
        return new Response(JSON.stringify({ subSkills: result.subSkills }), {
            headers: { 'Content-Type': 'application/json' }
        });
    } catch (e) {
        mqWarn('sub-skill-gen', 'generate_failed', e);
        return new Response(JSON.stringify({ error: 'Sub-skill generation failed' }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' }
        });
    }
}
