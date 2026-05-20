export interface ImageGenerateOptions {
    seed?: number;
}

export interface ImageProvider {
    name: string;
    generate(prompt: string, gameId: string, options?: ImageGenerateOptions): Promise<string | null>;
}
