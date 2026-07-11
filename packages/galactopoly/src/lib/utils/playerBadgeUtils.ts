/**
 * Glow-ring badge helpers (design handoff 1b).
 */

/** Convert #rrggbb (or #rgb) to rgba() for the soft player-color glow. */
export function playerColorGlow(hex: string, alpha = 0.75): string {
    const raw = hex.replace('#', '').trim();
    const full =
        raw.length === 3
            ? raw
                  .split('')
                  .map(c => c + c)
                  .join('')
            : raw;
    if (full.length !== 6 || /[^0-9a-f]/i.test(full)) {
        return `rgba(255, 255, 255, ${alpha})`;
    }
    const r = parseInt(full.slice(0, 2), 16);
    const g = parseInt(full.slice(2, 4), 16);
    const b = parseInt(full.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
