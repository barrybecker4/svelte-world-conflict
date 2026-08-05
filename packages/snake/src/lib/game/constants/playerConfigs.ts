interface PlayerColorConfig {
    slotIndex: number;
    defaultName: string;
    color: string;
    glow: string;
}

// Slot 0 is blue so a solo snake is not apple-red against food.
const PLAYER_CONFIGS: PlayerColorConfig[] = [
    { slotIndex: 0, defaultName: 'Frost', color: '#3b82f6', glow: '#60a5fa' },
    { slotIndex: 1, defaultName: 'Viper', color: '#22c55e', glow: '#4ade80' },
    { slotIndex: 2, defaultName: 'Blaze', color: '#ef4449', glow: '#f87179' },
    { slotIndex: 3, defaultName: 'Bolt', color: '#eab308', glow: '#facc15' },
    { slotIndex: 4, defaultName: 'Phantom', color: '#a855f7', glow: '#c084fc' },
    { slotIndex: 5, defaultName: 'Rogue', color: '#f97316', glow: '#fb923c' }
];

export function getPlayerColor(slotIndex: number): string {
    return PLAYER_CONFIGS[slotIndex]?.color ?? '#94a3b8';
}

export function getPlayerGlow(slotIndex: number): string {
    return PLAYER_CONFIGS[slotIndex]?.glow ?? '#cbd5e1';
}

export function getPlayerDefaultName(slotIndex: number): string {
    return PLAYER_CONFIGS[slotIndex]?.defaultName ?? `Snake ${slotIndex + 1}`;
}
