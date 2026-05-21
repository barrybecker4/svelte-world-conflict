export interface ImageReferenceInput {
    label: string;
    blob: Blob;
}

export interface ImageGenerateOptions {
    seed?: number;
    useConsistentImages?: boolean;
    width?: number;
    height?: number;
    references?: ImageReferenceInput[];
}

export interface ImageProvider {
    name: string;
    generate(prompt: string, gameId: string, options?: ImageGenerateOptions): Promise<string | null>;
}
