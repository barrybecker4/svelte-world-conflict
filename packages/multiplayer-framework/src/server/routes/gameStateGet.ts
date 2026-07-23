import { parseForSlotParam } from '../../shared/api/parseForSlot';
import { jsonResponse } from '../jsonResponse';
import { requirePlatform } from '../platform';
import type { GameRecordLoadStorage } from './namedSeatLobbyStorage';

export type GameStateStorageLike<TGame> = GameRecordLoadStorage<TGame>;

export type CreateGameStateGetHandlerOptions<TPlatform, TGame> = {
    createStorage: (platform: TPlatform) => GameStateStorageLike<TGame>;
    redactGame: (game: TGame, forSlot: number | null) => unknown;
};

type GameStateGetRequest = {
    params: { gameId?: string };
    url: URL;
    platform: unknown;
};

export function createGameStateGetHandler<TPlatform, TGame>(
    options: CreateGameStateGetHandlerOptions<TPlatform, TGame>
) {
    return async ({ params, url, platform }: GameStateGetRequest): Promise<Response> => {
        const validPlatform = requirePlatform(platform as TPlatform | undefined);
        const storage = options.createStorage(validPlatform);
        const game = await storage.loadGame(params.gameId!);
        if (!game) {
            return jsonResponse({ error: 'Game not found' }, 404);
        }

        const forSlot = parseForSlotParam(url.searchParams.get('forSlot'));
        return jsonResponse(options.redactGame(game, forSlot));
    };
}
