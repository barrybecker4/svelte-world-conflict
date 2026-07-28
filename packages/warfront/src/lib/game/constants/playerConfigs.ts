interface PlayerColorConfig {
    slotIndex: number;
    defaultName: string;
    color: string;
}

const PLAYER_CONFIGS: PlayerColorConfig[] = [
    { slotIndex: 0, defaultName: 'Vanguard', color: '#3b82f6' },
    { slotIndex: 1, defaultName: 'Ironside', color: '#ef4449' },
    { slotIndex: 2, defaultName: 'Warden', color: '#22c55e' },
    { slotIndex: 3, defaultName: 'Sledge', color: '#eab308' },
    { slotIndex: 4, defaultName: 'Specter', color: '#a855f7' },
    { slotIndex: 5, defaultName: 'Fury', color: '#f97316' },
    { slotIndex: 6, defaultName: 'Cipher', color: '#14b8a6' },
    { slotIndex: 7, defaultName: 'Havoc', color: '#ec4899' }
];

export function getPlayerColor(slotIndex: number): string {
    return PLAYER_CONFIGS[slotIndex]?.color ?? '#94a3b8';
}

export function getPlayerDefaultName(slotIndex: number): string {
    return PLAYER_CONFIGS[slotIndex]?.defaultName ?? `Commander ${slotIndex + 1}`;
}
