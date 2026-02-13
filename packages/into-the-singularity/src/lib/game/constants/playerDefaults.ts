/** Default display names for AI / open slots when not user-provided */
export const DEFAULT_PLAYER_NAMES = [
    'Nova',
    'Nebula',
    'Aurora',
    'Solaris',
    'Cosmos',
    'Pulsar',
    'Quasar',
    'Comet',
    'Vortex',
    'Stellar'
];

export function getDefaultPlayerName(slotIndex: number): string {
    return DEFAULT_PLAYER_NAMES[slotIndex] ?? `Player ${slotIndex + 1}`;
}
