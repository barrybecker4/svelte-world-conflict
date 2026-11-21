import type { Player, ShipState } from '#lib/game/entities/gameTypes.js';

export const TIEBREAK_RULE = 'Most kills wins. Ties go to fewer deaths; a full tie is a draw.';

export function countAliveShips(players: Player[], ships: Record<number, ShipState>): number {
    return players.filter(p => {
        const ship = ships[p.slotIndex];
        return ship?.alive && ship.respawnTicksRemaining <= 0;
    }).length;
}

export function compareByScore(a: Player, b: Player): number {
    if (b.kills !== a.kills) return b.kills - a.kills;
    return a.deaths - b.deaths;
}

export function sortPlayersByScore(players: Player[]): Player[] {
    return [...players].sort(compareByScore);
}
