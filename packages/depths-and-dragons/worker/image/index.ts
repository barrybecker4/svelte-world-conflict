import type { DndWorkerEnv } from '../env';
import type { ImageProvider } from './types';
import { StubImageProvider } from './StubImageProvider';
import { WorkersAIImageProvider } from './WorkersAIImage';

export function createImageProvider(env: DndWorkerEnv): ImageProvider {
    if (!env.SCENE_IMAGES) {
        return new StubImageProvider();
    }
    const kleinModel =
        env.WORKERS_AI_SCENE_IMAGE_MODEL?.trim() || '@cf/black-forest-labs/flux-2-klein-4b';
    return new WorkersAIImageProvider(
        env.AI,
        env.SCENE_IMAGES,
        env.SESSION_PUBLIC_URL,
        kleinModel
    );
}

export type { ImageProvider } from './types';
