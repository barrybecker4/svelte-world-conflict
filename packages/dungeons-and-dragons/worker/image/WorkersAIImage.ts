import type { DndWorkerEnv } from '../env';
import type { ImageProvider } from './types';

const FLUX_MODEL = '@cf/black-forest-labs/flux-1-schnell';

export class WorkersAIImageProvider implements ImageProvider {
    name = 'workers-ai-flux';

    constructor(
        private ai: Ai,
        private bucket?: R2Bucket
    ) {}

    async generate(prompt: string, gameId: string): Promise<string | null> {
        if (!this.bucket) return null;
        try {
            const result = await this.ai.run(FLUX_MODEL, { prompt });
            const bytes = result as ArrayBuffer | Uint8Array;
            if (!bytes) return null;
            const key = `images/${gameId}/${Date.now()}.png`;
            const body = bytes instanceof ArrayBuffer ? bytes : bytes.buffer;
            await this.bucket.put(key, body, { httpMetadata: { contentType: 'image/png' } });
            return `/${key}`;
        } catch {
            return null;
        }
    }
}
