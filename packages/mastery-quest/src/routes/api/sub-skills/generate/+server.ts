import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { generateSubSkillsFromWorker } from '#lib/server/notify.js';
import { findCuratedTopic } from '@mastery-quest/game-core/topics';

export const POST: RequestHandler = async ({ request, platform }) => {
    const body = (await request.json()) as { topic?: string; curatedId?: string };

    if (body.curatedId) {
        const curated = findCuratedTopic(body.curatedId);
        if (curated) {
            return json({ subSkills: curated.subSkills, source: 'curated' });
        }
    }

    const topic = body.topic?.trim();
    if (!topic) return json({ error: 'topic required' }, { status: 400 });

    const subSkills = await generateSubSkillsFromWorker(platform, topic);
    if (!subSkills) {
        return json(
            { error: 'Sub-skill generation failed. Check that the session worker is running.' },
            { status: 503 }
        );
    }

    return json({ subSkills, source: 'ai' });
};
