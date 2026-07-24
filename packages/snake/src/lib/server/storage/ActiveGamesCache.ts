import { createActiveGamesCacheHelpers } from 'multiplayer-framework/shared';

const helpers = createActiveGamesCacheHelpers('sn_active_games');

export const ACTIVE_GAMES_KEY = helpers.ACTIVE_GAMES_KEY;
export const updateActiveGamesCache = helpers.updateActiveGamesCache;
export const removeFromActiveGamesCache = helpers.removeFromActiveGamesCache;
export const getActiveGamesCache = helpers.getActiveGamesCache;
export const saveActiveGamesCache = helpers.saveActiveGamesCache;
export type { ActiveGamesList } from 'multiplayer-framework/shared';
