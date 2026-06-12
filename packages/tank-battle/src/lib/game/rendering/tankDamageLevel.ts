export type TankDamageLevel = 'healthy' | 'damaged' | 'critical';

export function getTankDamageLevel(health: number, maxHealth: number): TankDamageLevel {
    const pct = maxHealth > 0 ? health / maxHealth : 0;
    if (pct < 0.25) return 'critical';
    if (pct < 0.5) return 'damaged';
    return 'healthy';
}
