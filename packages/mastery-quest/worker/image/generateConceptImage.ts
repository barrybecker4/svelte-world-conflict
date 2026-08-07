import type { MqWorkerEnv } from '../env';
import { mqLog, mqWarn } from '../mqLog';
import { shouldSkipConceptImage } from './conceptImagePolicy';

const FLUX_MODEL = '@cf/black-forest-labs/flux-1-schnell';

export async function generateConceptImage(env: MqWorkerEnv, prompt: string, gameId: string): Promise<string | null> {
    if (!env.AI || !env.CONCEPT_IMAGES || !env.SESSION_PUBLIC_URL) return null;

    if (shouldSkipConceptImage(true, prompt)) {
        mqLog(gameId, 'concept_image_skipped_unsuitable', { prompt: prompt.slice(0, 160) });
        return null;
    }

    const started = Date.now();
    const fullPrompt = buildConceptImagePrompt(prompt);

    mqLog(gameId, 'concept_image_start', { chars: fullPrompt.length });

    let imageBase64: string | null = null;
    try {
        const result = (await env.AI.run(FLUX_MODEL, {
            prompt: fullPrompt,
            num_steps: 4
        })) as { image?: string } | string;

        if (typeof result === 'string') {
            imageBase64 = result;
        } else if (result?.image) {
            imageBase64 = result.image;
        }
    } catch (e) {
        mqWarn(gameId, 'concept_image_generate_failed', e);
        return null;
    }

    if (!imageBase64) {
        mqWarn(gameId, 'concept_image_empty_result', {});
        return null;
    }

    try {
        const binaryStr = atob(imageBase64);
        const bytes = new Uint8Array(binaryStr.length);
        for (let i = 0; i < binaryStr.length; i++) {
            bytes[i] = binaryStr.charCodeAt(i);
        }

        const fileId = `${Date.now()}`;
        const key = `images/${gameId}/${fileId}.jpeg`;
        await env.CONCEPT_IMAGES.put(key, bytes.buffer, {
            httpMetadata: { contentType: 'image/jpeg' }
        });

        const url = `${env.SESSION_PUBLIC_URL}/concept-images/${gameId}/${fileId}.jpeg`;
        mqLog(gameId, 'concept_image_stored', { ms: Date.now() - started, url });
        return url;
    } catch (e) {
        mqWarn(gameId, 'concept_image_store_failed', e);
        return null;
    }
}

function buildConceptImagePrompt(prompt: string): string {
    return [
        'Clean educational illustration for a student learning app.',
        'Flat vector style, soft pastel colors, ample white space, simple shapes.',
        'CRITICAL: absolutely no text, letters, numbers, words, titles, captions, labels, equations, formulas, fractions, or mathematical symbols anywhere in the image.',
        'Show only physical objects, icons, or spatial relationships that teach without readable writing.',
        `Subject: ${prompt}`
    ].join(' ');
}
