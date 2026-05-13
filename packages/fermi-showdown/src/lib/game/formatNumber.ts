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

const SCALE_WORD: Record<number, string> = {
    1: 'thousand',
    2: 'million',
    3: 'billion',
    4: 'trillion',
    5: 'quadrillion (10^15; U.S. short scale, not SI peta)'
};

function fermiLargeParts(value: number): { mantissaStr: string; unitIndex: number } | null {
    if (!Number.isFinite(value) || value <= 0 || value < 1000) return null;
    const units = ['', 'k', 'M', 'B', 'T', 'P'];
    let u = 0;
    let n = value;
    while (n >= 1000 && u < units.length - 1) {
        n /= 1000;
        u++;
    }
    const d = n >= 100 ? 0 : n >= 10 ? 1 : 2;
    return { mantissaStr: n.toFixed(d), unitIndex: u };
}

/**
 * Long-form explanation for tooltips and accessibility (matches {@link formatFermiNumber} tiers).
 */
export function describeFermiNumber(value: number): string {
    if (!Number.isFinite(value) || value <= 0) {
        return 'Not a positive number.';
    }
    if (value < 1e-6) {
        return `Very small positive number: ${value.toExponential(1)} (shown in scientific notation).`;
    }
    if (value < 1000) {
        const compact = formatFermiNumber(value);
        if (value < 10) {
            return `About ${compact} on the readout (a value between 1 and 10).`;
        }
        return `About ${Math.round(value).toLocaleString('en-US')} (${compact} on the readout).`;
    }
    const parts = fermiLargeParts(value);
    if (!parts) return formatFermiNumber(value);
    const { mantissaStr, unitIndex } = parts;
    const scale = SCALE_WORD[unitIndex] ?? 'large number';
    const unsafe = value > Number.MAX_SAFE_INTEGER;
    if (unsafe) {
        return (
            `${mantissaStr} ${scale}; compact readout is ${formatFermiNumber(value)}. ` +
            `Order of magnitude about ${value.toExponential(2)} (too large to spell every digit accurately).`
        );
    }
    const full = Math.round(value).toLocaleString('en-US');
    return `About ${mantissaStr} ${scale} (${full}).`;
}
