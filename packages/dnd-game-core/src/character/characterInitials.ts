/** Fallback glyph used when a character has no name to derive initials from. */
export const UNKNOWN_INITIALS = '?';

/**
 * Up to two uppercase initials derived from a character name.
 * Returns `?` when the name has no usable letters.
 */
export function characterInitials(name: string): string {
    const initials = name
        .trim()
        .split(/\s+/)
        .map((w) => w[0] ?? '')
        .join('')
        .slice(0, 2)
        .toUpperCase();
    return initials || UNKNOWN_INITIALS;
}
