/**
 * Color name mappings for solar system sets
 */
export const COLOR_NAMES: Record<string, string> = {
    'brown': 'Brown Solar System',
    'light-blue': 'Light Blue Solar System',
    'purple': 'Purple Solar System',
    'orange': 'Orange Solar System',
    'red': 'Red Solar System',
    'yellow': 'Yellow Solar System',
    'green': 'Green Solar System',
    'blue': 'Blue Solar System'
};

/**
 * Get the display name for a color
 */
export function getSetNameForColor(color: string): string {
    return COLOR_NAMES[color] || `${color} Solar System`;
}
