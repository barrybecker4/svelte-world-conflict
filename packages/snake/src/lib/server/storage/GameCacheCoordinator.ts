import { GameCacheCoordinator as FrameworkCoordinator } from 'multiplayer-framework/shared';
import type { GameRecord } from './types';
import type { KVStorage } from './KVStorage';
import { updateOpenGamesCache, removeFromOpenGamesCache } from './OpenGamesCache';
import { updateActiveGamesCache, removeFromActiveGamesCache } from './ActiveGamesCache';

export class GameCacheCoordinator extends FrameworkCoordinator<GameRecord> {
    constructor(storage: KVStorage) {
        super(storage, {
            updateOpenGamesCache,
            removeFromOpenGamesCache,
            updateActiveGamesCache,
            removeFromActiveGamesCache
        });
    }
}
