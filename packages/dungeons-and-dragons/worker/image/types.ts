export interface ImageProvider {
    name: string;
    generate(prompt: string, gameId: string): Promise<string | null>;
}
