import type { WebHockeyState } from '#lib/game/entities/gameTypes.js';

export function isWebHockeyQuiescent(state: WebHockeyState): boolean {
    return state.phase === 'finished';
}
