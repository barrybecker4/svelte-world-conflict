/**
 * Pure helpers for dividend distribution.
 *
 * Two layers:
 *   1. `distributeDividend` — unit-agnostic largest-remainder allocator. Takes an
 *      integer payout and a list of holders with integer share counts; returns
 *      per-holder integer amounts that sum exactly to the payout (no leaks).
 *   2. `computeDividendHolders` — walks a company's external stake registry
 *      (`portfolio.player_companies`) to assemble the holder list including the
 *      implicit founder share, with `isHuman` flags for the humanity nudge.
 *
 * The math layer is intentionally state-free so it can be exhaustively unit
 * tested for value-conservation under randomized inputs.
 */

import type { Company } from '#lib/game/types.js';

export interface DividendHolder {
    /**
     * Stable identifier for the recipient. For the founder portion this is the
     * payer company's id (founder share stays with the company itself when no
     * separate personal cash bucket exists). For external stakeholders this is
     * the holding company's id.
     */
    id: string;
    /** Whole-share count; must be a non-negative integer. Zero-share holders are dropped. */
    shares: number;
    /**
     * Whether the recipient is a human player (true) or an AI-controlled
     * company (false). Drives the political-stability / humanity macro nudge:
     * only human-recipient dollars contribute, AI-to-AI flows do not.
     */
    isHuman: boolean;
    /** Discriminator so callers can route founder-portion credits back to the payer. */
    kind: 'founder' | 'external';
}

export interface DividendDistribution {
    recipientId: string;
    amount: number;
    isHuman: boolean;
    kind: 'founder' | 'external';
}

/**
 * Largest-remainder integer allocator.
 *
 * Distributes `payout` (integer atomic units, e.g. whole USD or cents — the
 * helper is unit-agnostic) across `holders` proportional to their share counts.
 *
 * Guarantees:
 *   - `Σ result.amount === payout` exactly (no rounding leak in either direction).
 *   - Each amount is `floor(payout * shares / totalShares)` plus 0 or 1 from
 *     the remainder pass.
 *   - Remainder cents are awarded by largest fractional remainder, ties broken
 *     by the holder's index in the input list (deterministic and reproducible).
 *   - Output preserves the input order of holders, with zero-share holders
 *     dropped entirely.
 *
 * Throws on invalid inputs (non-integer / negative payout or shares, or a
 * positive payout with no positive-share holders) — the caller must
 * pre-validate, or be willing to crash on bad state.
 */
export function distributeDividend(payout: number, holders: DividendHolder[]): DividendDistribution[] {
    if (!Number.isInteger(payout) || payout < 0 || !Number.isFinite(payout)) {
        throw new Error(`distributeDividend: payout must be a non-negative integer, got ${payout}`);
    }
    for (let i = 0; i < holders.length; i++) {
        const s = holders[i].shares;
        if (!Number.isInteger(s) || s < 0 || !Number.isFinite(s)) {
            throw new Error(`distributeDividend: holders[${i}].shares must be a non-negative integer, got ${s}`);
        }
    }

    if (payout === 0) return [];

    const positives: { holder: DividendHolder; idx: number }[] = [];
    for (let i = 0; i < holders.length; i++) {
        if (holders[i].shares > 0) positives.push({ holder: holders[i], idx: i });
    }
    if (positives.length === 0) {
        throw new Error('distributeDividend: cannot distribute non-zero payout to zero positive-share holders');
    }

    const payoutBI = BigInt(payout);
    const totalSharesBI = positives.reduce((sum, p) => sum + BigInt(p.holder.shares), 0n);

    const computed = positives.map(p => {
        const numerator = payoutBI * BigInt(p.holder.shares);
        const floorBI = numerator / totalSharesBI;
        const remainderBI = numerator % totalSharesBI;
        return { holder: p.holder, idx: p.idx, floorBI, remainderBI };
    });

    const floorSumBI = computed.reduce((sum, c) => sum + c.floorBI, 0n);
    const leftoverBI = payoutBI - floorSumBI;

    const sortedByRemainder = [...computed].sort((a, b) => {
        if (b.remainderBI > a.remainderBI) return 1;
        if (b.remainderBI < a.remainderBI) return -1;
        return a.idx - b.idx;
    });

    const extras = new Set<number>();
    const leftoverN = Number(leftoverBI);
    for (let i = 0; i < leftoverN; i++) {
        extras.add(sortedByRemainder[i].idx);
    }

    return computed.map(c => ({
        recipientId: c.holder.id,
        amount: Number(c.floorBI) + (extras.has(c.idx) ? 1 : 0),
        isHuman: c.holder.isHuman,
        kind: c.holder.kind
    }));
}

/**
 * Build the dividend-holder list for a company from the share registry implied
 * by `portfolio.player_companies` entries on every other company.
 *
 * The founder's implicit share count is `payer.sharesOutstanding - Σ external`.
 * If externals already hold all shares (extreme stake-purchase scenario) the
 * founder portion is zero and is omitted. Negative implied founder share is
 * defensively clamped to zero — this can only happen on corrupt state.
 *
 * `isHuman` is set from `!company.isAI` (the founder/holder is treated as
 * human-controlled when the controlling company is not AI).
 *
 * Note: this is a *snapshot* helper. Callers should snapshot the registry at
 * the start of weekly processing so a `stake_purchase` that closes mid-tick
 * does not retroactively shift the dividend distribution.
 */
export function computeDividendHolders(payer: Company, allCompanies: Iterable<Company>): DividendHolder[] {
    const sharesOutstanding = Math.max(0, Math.floor(payer.sharesOutstanding ?? 0));
    if (sharesOutstanding <= 0) return [];

    const externals: DividendHolder[] = [];
    let externalSharesTotal = 0;
    for (const other of allCompanies) {
        if (other.id === payer.id) continue;
        const held = other.portfolio?.player_companies?.get(payer.founderId);
        if (held == null) continue;
        const shares = Math.max(0, Math.floor(held));
        if (shares <= 0) continue;
        externals.push({
            id: other.id,
            shares,
            isHuman: !other.isAI,
            kind: 'external'
        });
        externalSharesTotal += shares;
    }

    const founderShares = Math.max(0, sharesOutstanding - externalSharesTotal);
    const holders: DividendHolder[] = [];
    if (founderShares > 0) {
        holders.push({
            id: payer.id,
            shares: founderShares,
            isHuman: !payer.isAI,
            kind: 'founder'
        });
    }
    holders.push(...externals);
    return holders;
}
