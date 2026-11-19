import type { Player, ShipState } from '#lib/game/entities/gameTypes.js';

export function countAliveShips(players: Player[], ships: Record<number, ShipState>): number {
    return players.filter(p => {
        const ship = ships[p.slotIndex];
        return ship?.alive && ship.respawnTicksRemaining <= 0;
    }).length;
}

export function sortPlayersByScore(players: Player[]): Player[] {
    return [...players].sort((a, b) => {
        if (b.kills !== a.kills) return b.kills - a.kills;
        return a.deaths - b.deaths;
    });
}
