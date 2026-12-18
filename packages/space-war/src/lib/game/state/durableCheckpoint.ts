import type { SpaceWarState } from '#lib/game/entities/gameTypes.js';

/**
 * Irreversible match progress: kills and deaths only ever increase. The room persists to DO
 * storage whenever this changes, so a DO restart cannot roll back a credited kill (#500).
 */
export function spaceWarDurableCheckpointKey(state: SpaceWarState): string {
    let kills = 0;
    let deaths = 0;
    for (const player of state.players) {
        kills += player.kills;
        deaths += player.deaths;
    }
    return `${kills}:${deaths}:${state.phase}`;
}
