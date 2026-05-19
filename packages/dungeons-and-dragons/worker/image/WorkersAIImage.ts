import type { ImageGenerateOptions, ImageProvider } from './types';
import { runWorkersAi } from '../llm/workersAiErrors';

const FLUX_MODEL = '@cf/black-forest-labs/flux-1-schnell';

export class WorkersAIImageProvider implements ImageProvider {
    name = 'workers-ai-flux';

    constructor(
        private ai: Ai,
        private bucket: R2Bucket,
        private publicBase: string | undefined
    ) {}

    async generate(
        prompt: string,
        gameId: string,
        options?: ImageGenerateOptions
    ): Promise<string | null> {
        const base = this.publicBase?.trim().replace(/\/$/, '');
        if (!base) {
            throw new Error('SESSION_PUBLIC_URL must be set on the session worker for scene image URLs');
        }

        const input: { prompt: string; steps: number; seed?: number } = { prompt, steps: 4 };
        if (options?.seed != null) {
            input.seed = options.seed;
        }
        const response = await runWorkersAi<{ image?: string }>(this.ai, FLUX_MODEL, input);
        if (!response?.image || typeof response.image !== 'string') {
            throw new Error('Workers AI Flux returned no image payload');
        }

        const binaryString = atob(response.image);
        const img = Uint8Array.from(binaryString, (m) => m.codePointAt(0)!);
        const fileId = `${Date.now()}`;
        const key = `images/${gameId}/${fileId}.jpeg`;
        await this.bucket.put(key, img, { httpMetadata: { contentType: 'image/jpeg' } });

        return `${base}/scene-images/${gameId}/${fileId}.jpeg`;
    }
}
