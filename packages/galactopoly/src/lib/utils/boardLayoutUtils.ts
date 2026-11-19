/**
 * Utility functions for board layout and space rendering
 */
import type { BoardSpace } from '#lib/game/entities/gameTypes.js';
import { getPropertyById } from '#lib/game/constants/properties.js';
import { SPACEPORT_PROPERTIES, UTILITY_PROPERTIES } from '#lib/game/constants/boardLayout.js';

// Corner positions (square spaces)
export const CORNER_POSITIONS = [0, 10, 20, 30];

export const BOARD_COLOR_MIX = {
    unownedBanner: { base: 0.88, black: 0.12 },
    ownedBanner: { base: 0.78, white: 0.22 },
    spaceTypeMute: { base: 0.7, mute: 0.3 }
} as const;

export const BOARD_SPACE_MUTE = '#64748b';

const SPACE_TYPE_COLORS: Record<string, string> = {
    hyperwarp: '#4ade80',
    property: '#60a5fa',
    spaceport: '#f1f5f9',
    utility: '#b7abfa',
    'random-events': '#e88171',
    'social-admin': '#d4a574',
    'interstellar-prison': '#f472b6',
    lottery: '#fb923c',
    'go-to-prison': '#ef4444',
    'wealth-tax': '#cc3656',
    'luxury-tax': '#cc3646'
};

/**
 * Returns a CSS color-mix() expression for board tile styling.
 */
export function mixBoardColor(base: string, mixTarget: string, basePercent: number): string {
    const basePct = Math.round(basePercent * 100);
    const mixPct = 100 - basePct;
    return `color-mix(in srgb, ${base} ${basePct}%, ${mixTarget} ${mixPct}%)`;
}

export function getUnownedBannerColor(base: string): string {
    return mixBoardColor(base, '#000000', BOARD_COLOR_MIX.unownedBanner.base);
}

export function getOwnedBannerColor(base: string): string {
    return mixBoardColor(base, '#ffffff', BOARD_COLOR_MIX.ownedBanner.base);
}

/**
 * Check if a space is a corner
 */
export function isCorner(position: number): boolean {
    return CORNER_POSITIONS.includes(position);
}

/**
 * Get muted space type color for board backgrounds (improves token contrast)
 */
export function getSpaceTypeColor(type: string): string {
    const raw = SPACE_TYPE_COLORS[type] ?? '#94a3b8';
    if (type === 'spaceport' || type === 'property') {
        return raw;
    }
    return mixBoardColor(raw, BOARD_SPACE_MUTE, BOARD_COLOR_MIX.spaceTypeMute.base);
}

/**
 * Get spaceport banner color (faded green)
 */
export function getSpaceportBannerColor(): string {
    return '#90ee90'; // Faded green
}

/**
 * Get property color (solar system color) for banner
 */
export function getPropertyColor(space: BoardSpace): string | null {
    if (space.type !== 'property' || !space.id) return null;
    const property = getPropertyById(space.id);
    if (!property) return null;

    // Map property colors to banner colors
    const colorMap: Record<string, string> = {
        brown: '#8b4513',
        'light-blue': '#87ceeb',
        purple: '#9370db',
        orange: '#ff8c00',
        red: '#dc143c',
        yellow: '#ffd700',
        green: '#228b22',
        blue: '#4169e1'
    };
    return colorMap[property.color] || '#60a5fa';
}

/**
 * Transform origin for property hover zoom so tiles expand inward from the board edge.
 * Board layout: bottom 0–10, right 11–19, top 20–30, left 31–39.
 */
export function getPropertyHoverTransformOrigin(position: number): string {
    switch (position) {
        case 0:
            return 'bottom left';
        case 10:
            return 'bottom right';
        case 20:
            return 'top right';
        case 30:
            return 'top left';
    }

    if (position >= 21 && position <= 29) return 'top center';
    if (position >= 1 && position <= 9) return 'bottom center';
    if (position >= 31 && position <= 39) return 'center left';
    if (position >= 11 && position <= 19) return 'center right';

    return 'center';
}

/**
 * Get property price
 */
export function getPropertyPrice(space: BoardSpace): number | null {
    if (space.type === 'property' && space.id) {
        const property = getPropertyById(space.id);
        return property?.price || null;
    }
    if (space.type === 'spaceport' && space.id) {
        const spaceport = SPACEPORT_PROPERTIES.find(sp => sp.id === space.id);
        return spaceport?.price || null;
    }
    if (space.type === 'utility' && space.id) {
        const utility = UTILITY_PROPERTIES.find(u => u.id === space.id);
        return utility?.price || null;
    }
    return null;
}
