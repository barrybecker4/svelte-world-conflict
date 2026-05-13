/**
 * Compact positive-number display for Fermi UI (order-of-magnitude friendly).
 */
export function formatFermiNumber(value: number): string {
    if (!Number.isFinite(value) || value <= 0) return '—';
    if (value < 1e-6) return value.toExponential(1);
    if (value < 1000) {
        return value < 10 ? value.toPrecision(2) : Math.round(value).toLocaleString();
    }
    /** Powers of 1000; B = billion (10^9), familiar in English; T/P follow trillions. */
    const units = ['', 'k', 'M', 'B', 'T', 'P'];
    let u = 0;
    let n = value;
    while (n >= 1000 && u < units.length - 1) {
        n /= 1000;
        u++;
    }
    const d = n >= 100 ? 0 : n >= 10 ? 1 : 2;
    return `${n.toFixed(d)}${units[u]}`;
}
