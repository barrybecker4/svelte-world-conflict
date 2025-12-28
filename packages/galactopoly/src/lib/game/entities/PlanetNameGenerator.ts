/**
 * Planet Name Generator for Galactopoly
 * Generates planet names using solar system prefix + planet suffix
 * Similar to galactic-conflict naming system
 */

// Solar system prefixes (used for color groups)
const SOLAR_SYSTEM_PREFIXES: Record<string, string[]> = {
    'brown': ['Aridus', 'Desertia', 'Sahara', 'Dune'],
    'light-blue': ['Aquaria', 'Oceanus', 'Marinus', 'Neptune'],
    'purple': ['Violeta', 'Lavendus', 'Indigo', 'Amethyst'],
    'orange': ['Citrus', 'Tangerine', 'Mandarin', 'Aurelius'],
    'red': ['Crimson', 'Scarlet', 'Ruby', 'Phoenix'],
    'yellow': ['Aurelia', 'Solara', 'Helios', 'Solaris'],
    'green': ['Verdant', 'Emerald', 'Jade', 'Viridis'],
    'blue': ['Azure', 'Cobalt', 'Cerulean', 'Cyan']
};

// Planet suffixes - each solar system gets a unique suffix
// Only brown system uses "Prime", others use different suffixes
const SOLAR_SYSTEM_SUFFIXES: Record<string, string> = {
    'brown': 'Prime',           // Only this system uses "Prime"
    'light-blue': 'Major',
    'purple': 'Minor',
    'orange': 'Proxima',
    'red': 'Centauri',
    'yellow': 'Nova',
    'green': 'Stella',
    'blue': 'Astra'
};

/**
 * Generate a planet name for a property
 * @param color The color group (solar system) of the property
 * @param index The index within the color group (0-based)
 * @returns A planet name like "Aridus Prime" or "Aquaria Major"
 */
export function generatePlanetName(color: string, index: number): string {
    const prefixes = SOLAR_SYSTEM_PREFIXES[color] || ['Unknown'];
    const prefix = prefixes[index % prefixes.length];
    const suffix = SOLAR_SYSTEM_SUFFIXES[color] || 'Prime';
    
    return `${prefix} ${suffix}`;
}

