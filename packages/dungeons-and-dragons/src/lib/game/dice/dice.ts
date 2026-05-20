export const MAX_ROLLS_PER_TURN = 12;

export function rollDie(sides: number, rng: () => number): number {
    if (sides < 1) throw new Error(`Invalid die sides: ${sides}`);
    return Math.floor(rng() * sides) + 1;
}

/** Uniform [0, 1) using crypto when available. */
export function createRng(cryptoRef: Crypto = globalThis.crypto): () => number {
    return () => {
        const buf = new Uint32Array(1);
        cryptoRef.getRandomValues(buf);
        return buf[0]! / (0xffffffff + 1);
    };
}

export interface ParsedDiceExpression {
    count: number;
    sides: number;
    modifier: number;
}

const DICE_EXPR_RE = /^(\d+)d(\d+)(?:\s*([+-])\s*(\d+))?$/i;

export function parseDiceExpression(expr: string): ParsedDiceExpression | null {
    const trimmed = expr.trim().replace(/\s+/g, '');
    const m = trimmed.match(DICE_EXPR_RE);
    if (!m) return null;
    const count = Number.parseInt(m[1]!, 10);
    const sides = Number.parseInt(m[2]!, 10);
    if (!Number.isFinite(count) || !Number.isFinite(sides) || count < 1 || sides < 1) return null;
    let modifier = 0;
    if (m[3] && m[4]) {
        const n = Number.parseInt(m[4]!, 10);
        if (!Number.isFinite(n)) return null;
        modifier = m[3] === '-' ? -n : n;
    }
    return { count, sides, modifier };
}

export function rollDiceExpression(expr: string, rng: () => number): number | null {
    const parsed = parseDiceExpression(expr);
    if (!parsed) return null;
    let sum = parsed.modifier;
    for (let i = 0; i < parsed.count; i++) {
        sum += rollDie(parsed.sides, rng);
    }
    return sum;
}
