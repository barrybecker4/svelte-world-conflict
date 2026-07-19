/** Format a stockpile amount for the Mass/Energy bar. */
export function formatResourceStock(n: number): string {
    return n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(Math.floor(n));
}

/** Format a signed net rate for the Mass/Energy bar (e.g. +12.5, -3). */
export function formatSignedRate(n: number): string {
    const rounded = Math.round(n * 10) / 10;
    return `${rounded >= 0 ? '+' : ''}${rounded}`;
}

/** Format an absolute income/rate for structure tooltips (no leading +). */
export function formatRate(n: number): string {
    const rounded = Math.round(n * 10) / 10;
    return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}
