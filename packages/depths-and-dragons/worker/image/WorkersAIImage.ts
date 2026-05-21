import type { ImageGenerateOptions, ImageProvider } from './types';
import { runWorkersAi, runWorkersAiMultipart } from '../llm/workersAiErrors';

const FLUX_SCHNELL_MODEL = '@cf/black-forest-labs/flux-1-schnell';
const FLUX_KLEIN_DEFAULT = '@cf/black-forest-labs/flux-2-klein-4b';

export class WorkersAIImageProvider implements ImageProvider {
    name = 'workers-ai-flux';

    constructor(
        private ai: Ai,
        private bucket: R2Bucket,
        private publicBase: string | undefined,
        private kleinModel: string = FLUX_KLEIN_DEFAULT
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

        const imageBase64 = options?.useConsistentImages
            ? await this.generateKlein(prompt, options)
            : await this.generateSchnell(prompt, options);

        const binaryString = atob(imageBase64);
        const img = Uint8Array.from(binaryString, (m) => m.codePointAt(0)!);
        const fileId = `${Date.now()}`;
        const key = `images/${gameId}/${fileId}.jpeg`;
        await this.bucket.put(key, img, { httpMetadata: { contentType: 'image/jpeg' } });

        return `${base}/scene-images/${gameId}/${fileId}.jpeg`;
    }

    private async generateSchnell(prompt: string, options?: ImageGenerateOptions): Promise<string> {
        const input: { prompt: string; steps: number; seed?: number } = { prompt, steps: 4 };
        if (options?.seed != null) {
            input.seed = options.seed;
        }
        const response = await runWorkersAi<{ image?: string }>(this.ai, FLUX_SCHNELL_MODEL, input);
        if (!response?.image || typeof response.image !== 'string') {
            throw new Error('Workers AI Flux Schnell returned no image payload');
        }
        return response.image;
    }

    private async generateKlein(prompt: string, options: ImageGenerateOptions): Promise<string> {
        const width = options.width ?? 512;
        const height = options.height ?? 512;
        const form = new FormData();
        form.append('prompt', prompt);
        form.append('width', String(width));
        form.append('height', String(height));

        const refs = options.references ?? [];
        refs.forEach((ref, index) => {
            form.append(`input_image_${index}`, ref.blob, `ref-${index}.png`);
        });

        const response = await runWorkersAiMultipart<{ image?: string }>(
            this.ai,
            this.kleinModel,
            form
        );
        if (!response?.image || typeof response.image !== 'string') {
            throw new Error('Workers AI Flux Klein returned no image payload');
        }
        return response.image;
    }
}
