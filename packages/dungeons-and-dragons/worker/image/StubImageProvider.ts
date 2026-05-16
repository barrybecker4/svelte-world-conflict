import type { ImageProvider } from './types';

export class StubImageProvider implements ImageProvider {
    name = 'stub';

    async generate(_prompt: string, _gameId: string): Promise<string | null> {
        return null;
    }
}
