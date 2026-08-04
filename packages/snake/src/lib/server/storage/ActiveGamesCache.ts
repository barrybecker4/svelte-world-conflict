import { createActiveGamesCacheHelpers } from 'multiplayer-framework/shared';

const helpers = createActiveGamesCacheHelpers('sn_active_games');

export const updateActiveGamesCache = helpers.updateActiveGamesCache;
export const removeFromActiveGamesCache = helpers.removeFromActiveGamesCache;
