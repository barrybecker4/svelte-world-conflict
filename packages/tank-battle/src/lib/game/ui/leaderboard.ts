import type { Player, TankState } from '$lib/game/entities/gameTypes';

export interface LeaderboardPlayer extends Player {
    tank: TankState;
}

export function tankHealthPercent(tank: TankState): number {
    if (!tank.alive) return 0;
    return (tank.health / tank.maxHealth) * 100;
}

export function countAliveTanks(players: Player[], tanks: Record<number, TankState>): number {
    return players.filter(p => tanks[p.slotIndex]?.alive).length;
}

export function sortPlayersByHealth(
    players: Player[],
    tanks: Record<number, TankState>
): LeaderboardPlayer[] {
    return [...players]
        .filter(p => tanks[p.slotIndex])
        .sort((a, b) => {
            const aTank = tanks[a.slotIndex];
            const bTank = tanks[b.slotIndex];
            const aHealth = aTank?.alive ? aTank.health : 0;
            const bHealth = bTank?.alive ? bTank.health : 0;
            if (bHealth !== aHealth) return bHealth - aHealth;
            return a.slotIndex - b.slotIndex;
        })
        .map(p => ({ ...p, tank: tanks[p.slotIndex]! }));
}
