import type { DndWorkerEnv } from '../env';
import type { ImageProvider } from './types';
import { StubImageProvider } from './StubImageProvider';
import { WorkersAIImageProvider } from './WorkersAIImage';

export function createImageProvider(env: DndWorkerEnv, stub = true): ImageProvider {
    if (stub || !env.SCENE_IMAGES) {
        return new StubImageProvider();
    }
    return new WorkersAIImageProvider(env.AI, env.SCENE_IMAGES);
}

export type { ImageProvider } from './types';
