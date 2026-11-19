import type { TableGeometry, WebHockeyState } from '#lib/game/entities/gameTypes.js';

/** Tick snapshot tables omit static geometry; clients merge from the last full table. */
export function isSlimTickTable(table: TableGeometry): boolean {
    return table.walls.length === 0 && table.vertices.length === 0 && table.goals.length > 0;
}

/**
 * Alarm-path snapshot: drop static walls/vertices (rebuilt on the client from the
 * last full table). Goals are kept so `sealed` flags stay authoritative.
 */
export function projectWebHockeyTickSnapshot(state: WebHockeyState): WebHockeyState {
    return {
        ...state,
        table: {
            centerX: state.table.centerX,
            centerY: state.table.centerY,
            width: state.table.width,
            height: state.table.height,
            goals: state.table.goals,
            walls: [],
            vertices: []
        }
    };
}

/** Merge slim tick table onto the last full geometry (walls/vertices). */
export function mergeSlimTableOnto(
    previous: TableGeometry,
    incoming: TableGeometry
): TableGeometry {
    if (!isSlimTickTable(incoming)) return incoming;
    const prevBySlot = new Map(previous.goals.map(g => [g.slotIndex, g]));
    return {
        ...previous,
        centerX: incoming.centerX,
        centerY: incoming.centerY,
        width: incoming.width,
        height: incoming.height,
        goals: incoming.goals.map(g => {
            const prev = prevBySlot.get(g.slotIndex);
            return prev ? { ...prev, ...g } : { ...g };
        })
    };
}
