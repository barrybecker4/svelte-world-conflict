import type { TechCategory } from './techTreeMilestonesTypes';

/** Tailwind `*-500` hex values; aligns with category borders on tech milestone nodes. */
export const TECH_CATEGORY_ACCENT_HEX: Record<TechCategory, string> = {
    ai: '#a855f7',
    robotics: '#3b82f6',
    energy: '#eab308',
    materials: '#f59e0b',
    biotech: '#22c55e',
    neurotech: '#ec4899',
    quantum: '#06b6d4',
    space: '#6366f1',
};

export const TECH_CATEGORY_ACCENT_FALLBACK_HEX = '#6b7280';

/** Tailwind `*-200` label tints paired with each accent (used on tech cards). */
export const TECH_CATEGORY_LABEL_TEXT_HEX: Record<TechCategory, string> = {
    ai: '#e9d5ff',
    robotics: '#bfdbfe',
    energy: '#fef08a',
    materials: '#fde68a',
    biotech: '#bbf7d0',
    neurotech: '#fbcfe8',
    quantum: '#a5f3fc',
    space: '#c7d2fe',
};

export const TECH_CATEGORY_LABEL_TEXT_FALLBACK_HEX = '#e5e7eb';

export function techCategoryAccentHex(category: TechCategory | string): string {
    return TECH_CATEGORY_ACCENT_HEX[category as TechCategory] ?? TECH_CATEGORY_ACCENT_FALLBACK_HEX;
}

export function techCategoryLabelTextHex(category: TechCategory | string): string {
    return TECH_CATEGORY_LABEL_TEXT_HEX[category as TechCategory] ?? TECH_CATEGORY_LABEL_TEXT_FALLBACK_HEX;
}

/** Solid border color with ~60% opacity (Tailwind `border-*-500/60`), as 8-digit hex. */
export function techCategoryAccentBorderHex60(category: TechCategory | string): string {
    const base = techCategoryAccentHex(category);
    return base.length === 7 ? `${base}99` : base;
}
