import type { DndWorkerEnv } from '../env';
import type { ImageProvider } from './types';
import { StubImageProvider } from './StubImageProvider';
import { DEFAULT_KLEIN_GUIDANCE, WorkersAIImageProvider } from './WorkersAIImage';

function parseSceneImageGuidance(env: DndWorkerEnv): number {
    const raw = env.WORKERS_AI_SCENE_IMAGE_GUIDANCE?.trim();
    if (!raw) return DEFAULT_KLEIN_GUIDANCE;
    const parsed = Number.parseFloat(raw);
    return Number.isFinite(parsed) ? parsed : DEFAULT_KLEIN_GUIDANCE;
}

export function createImageProvider(env: DndWorkerEnv): ImageProvider {
    // Stub LLM e2e runs wrangler with --local (no remote AI proxy / API token).
    if (env.E2E_STUB_LLM === 'true' || !env.SCENE_IMAGES) {
        return new StubImageProvider();
    }
    const kleinModel = env.WORKERS_AI_SCENE_IMAGE_MODEL?.trim() || '@cf/black-forest-labs/flux-2-klein-4b';
    return new WorkersAIImageProvider(
        env.AI,
        env.SCENE_IMAGES,
        env.SESSION_PUBLIC_URL,
        kleinModel,
        parseSceneImageGuidance(env)
    );
}

export type { ImageGenerateOptions, ImageProvider, ImageReferenceInput } from './types';
export { StubImageProvider } from './StubImageProvider';
