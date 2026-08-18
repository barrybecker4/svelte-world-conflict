import { createActiveGamesCacheHelpers } from 'multiplayer-framework/shared';

const helpers = createActiveGamesCacheHelpers('splash_active_games');

export const updateActiveGamesCache = helpers.updateActiveGamesCache;
export const removeFromActiveGamesCache = helpers.removeFromActiveGamesCache;
export const getActiveGamesCache = helpers.getActiveGamesCache;
export const saveActiveGamesCache = helpers.saveActiveGamesCache;
export type { ActiveGamesList } from 'multiplayer-framework/shared';
