/**
 * Utility functions for property color handling
 */

export type PropertyColor =
    | 'brown'
    | 'light-blue'
    | 'purple'
    | 'orange'
    | 'red'
    | 'yellow'
    | 'green'
    | 'blue'
    | 'spaceport'
    | 'utility';

/**
 * Maps property color to CSS class name
 */
export function getPropertyColorClass(color: PropertyColor): string {
    const colorMap: Record<PropertyColor, string> = {
        brown: 'property-brown',
        'light-blue': 'property-light-blue',
        purple: 'property-purple',
        orange: 'property-orange',
        red: 'property-red',
        yellow: 'property-yellow',
        green: 'property-green',
        blue: 'property-blue',
        spaceport: 'spaceport',
        utility: 'utility'
    };
    return colorMap[color] || 'property-light-blue';
}

/**
 * Maps property color to hero CSS class name
 */
export function getPropertyHeroColorClass(color: PropertyColor): string {
    const colorMap: Record<PropertyColor, string> = {
        brown: 'hero-brown',
        'light-blue': 'hero-light-blue',
        purple: 'hero-purple',
        orange: 'hero-orange',
        red: 'hero-red',
        yellow: 'hero-yellow',
        green: 'hero-green',
        blue: 'hero-blue',
        spaceport: 'hero-green',
        utility: 'hero-utility'
    };
    return colorMap[color] || 'hero-light-blue';
}

/**
 * Gets CSS custom properties for property color backgrounds
 */
export function getPropertyColorStyles(color: PropertyColor): {
    '--property-bg-start': string;
    '--property-bg-end': string;
    borderColor: string;
} {
    const colorStyles: Record<
        PropertyColor,
        { '--property-bg-start': string; '--property-bg-end': string; borderColor: string }
    > = {
        brown: {
            '--property-bg-start': 'rgba(139, 69, 19, 0.3)',
            '--property-bg-end': 'rgba(139, 69, 19, 0.1)',
            borderColor: '#8b4513'
        },
        'light-blue': {
            '--property-bg-start': 'rgba(135, 206, 235, 0.3)',
            '--property-bg-end': 'rgba(135, 206, 235, 0.1)',
            borderColor: '#87ceeb'
        },
        purple: {
            '--property-bg-start': 'rgba(147, 112, 219, 0.3)',
            '--property-bg-end': 'rgba(147, 112, 219, 0.1)',
            borderColor: '#9370db'
        },
        orange: {
            '--property-bg-start': 'rgba(255, 140, 0, 0.3)',
            '--property-bg-end': 'rgba(255, 140, 0, 0.1)',
            borderColor: '#ff8c00'
        },
        red: {
            '--property-bg-start': 'rgba(220, 20, 60, 0.3)',
            '--property-bg-end': 'rgba(220, 20, 60, 0.1)',
            borderColor: '#dc143c'
        },
        yellow: {
            '--property-bg-start': 'rgba(255, 215, 0, 0.3)',
            '--property-bg-end': 'rgba(255, 215, 0, 0.1)',
            borderColor: '#ffd700'
        },
        green: {
            '--property-bg-start': 'rgba(34, 139, 34, 0.3)',
            '--property-bg-end': 'rgba(34, 139, 34, 0.1)',
            borderColor: '#228b22'
        },
        blue: {
            '--property-bg-start': 'rgba(65, 105, 225, 0.3)',
            '--property-bg-end': 'rgba(65, 105, 225, 0.1)',
            borderColor: '#4169e1'
        },
        spaceport: {
            '--property-bg-start': 'rgba(34, 197, 94, 0.3)',
            '--property-bg-end': 'rgba(34, 197, 94, 0.1)',
            borderColor: '#22c55e'
        },
        utility: {
            '--property-bg-start': 'rgba(251, 191, 36, 0.3)',
            '--property-bg-end': 'rgba(251, 191, 36, 0.1)',
            borderColor: '#fbbf24'
        }
    };
    return colorStyles[color] || colorStyles['light-blue'];
}
