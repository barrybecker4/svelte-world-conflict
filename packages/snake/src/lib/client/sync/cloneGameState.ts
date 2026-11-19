import type { SnakeState } from '#lib/game/entities/gameTypes.js';

/** Deep-clone authoritative state before reducer mutation or Svelte $state assignment.
 *  JSON round-trip: game state is JSON-serializable and this works on Svelte $state/$props proxies. */
export function cloneGameState(state: SnakeState): SnakeState {
    return JSON.parse(JSON.stringify(state)) as SnakeState;
}
