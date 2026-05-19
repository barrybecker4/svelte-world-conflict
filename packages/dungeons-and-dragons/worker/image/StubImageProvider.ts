import type { ImageGenerateOptions, ImageProvider } from './types';

export class StubImageProvider implements ImageProvider {
    name = 'stub';

    async generate(
        _prompt: string,
        _gameId: string,
        _options?: ImageGenerateOptions
    ): Promise<string | null> {
        return null;
    }
}
