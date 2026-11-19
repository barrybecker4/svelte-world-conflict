import { describe, it, expect } from 'vitest';
import { RandomNumberGenerator } from 'multiplayer-framework/shared';
import { distributeDividend, computeDividendHolders, type DividendHolder } from '../dividends';
import type { Company } from '#lib/game/types.js';

function holder(
    id: string,
    shares: number,
    isHuman: boolean,
    kind: DividendHolder['kind'] = 'external'
): DividendHolder {
    return { id, shares, isHuman, kind };
}

function buildPayer(overrides: Partial<Company> = {}): Company {
    const base = {
        id: 'payer',
        name: 'Payer Co',
        founderId: 'founder-A',
        sharesOutstanding: 1_000_000,
        portfolio: { player_companies: new Map() },
        isAI: false,
        ...overrides
    } as unknown as Company;
    return base;
}

function buildHolderCo(id: string, isAI: boolean, payerFounderId: string, sharesHeld: number): Company {
    return {
        id,
        founderId: `${id}-founder`,
        isAI,
        portfolio: { player_companies: new Map([[payerFounderId, sharesHeld]]) }
    } as unknown as Company;
}

describe('distributeDividend — conservation invariants', () => {
    it('Σ distributions === payout for randomized inputs (property)', () => {
        const rng = new RandomNumberGenerator('distributeDividend-conservation');
        for (let trial = 0; trial < 1000; trial++) {
            const numHolders = 1 + Math.floor(rng.next() * 9);
            const totalShares = 1_000_000;
            const cuts: number[] = [];
            for (let i = 0; i < numHolders - 1; i++) cuts.push(Math.floor(rng.next() * totalShares));
            cuts.sort((a, b) => a - b);
            const sharesPer: number[] = [];
            let prev = 0;
            for (const c of cuts) {
                sharesPer.push(c - prev);
                prev = c;
            }
            sharesPer.push(totalShares - prev);

            const holders = sharesPer.map((s, i) => holder(`h-${i}`, s, i % 2 === 0));
            const payout = Math.floor(rng.next() * 10_000_000);
            const result = distributeDividend(payout, holders);
            const sum = result.reduce((acc, r) => acc + r.amount, 0);
            expect(sum).toBe(payout);
            for (const r of result) {
                expect(Number.isInteger(r.amount)).toBe(true);
                expect(r.amount).toBeGreaterThanOrEqual(0);
            }
        }
    });

    it('emits no distributions for payout === 0 even with valid holders', () => {
        const result = distributeDividend(0, [holder('a', 100, true)]);
        expect(result).toEqual([]);
    });

    it('drops zero-share holders and never credits them', () => {
        const result = distributeDividend(100, [holder('zero', 0, true), holder('keep', 1, true)]);
        expect(result.find(r => r.recipientId === 'zero')).toBeUndefined();
        expect(result.find(r => r.recipientId === 'keep')?.amount).toBe(100);
    });

    it('preserves holder input order in output (sans zero-share holders)', () => {
        const result = distributeDividend(1000, [holder('a', 25, true), holder('b', 25, false), holder('c', 50, true)]);
        expect(result.map(r => r.recipientId)).toEqual(['a', 'b', 'c']);
    });
});

describe('distributeDividend — boundary / specification', () => {
    it('throws on non-integer payout', () => {
        expect(() => distributeDividend(1.5, [holder('a', 1, true)])).toThrow();
    });
    it('throws on negative payout', () => {
        expect(() => distributeDividend(-1, [holder('a', 1, true)])).toThrow();
    });
    it('throws on NaN payout', () => {
        expect(() => distributeDividend(Number.NaN, [holder('a', 1, true)])).toThrow();
    });
    it('throws on Infinity payout', () => {
        expect(() => distributeDividend(Number.POSITIVE_INFINITY, [holder('a', 1, true)])).toThrow();
    });
    it('throws on non-integer shares', () => {
        expect(() => distributeDividend(100, [holder('a', 1.5, true)])).toThrow();
    });
    it('throws on negative shares', () => {
        expect(() => distributeDividend(100, [holder('a', -1, true)])).toThrow();
    });
    it('throws when payout > 0 but no holder has positive shares', () => {
        expect(() => distributeDividend(100, [holder('a', 0, true)])).toThrow();
        expect(() => distributeDividend(100, [])).toThrow();
    });

    it('handles a single holder with all shares (gets the whole payout)', () => {
        const result = distributeDividend(7777, [holder('lone', 100, true)]);
        expect(result).toEqual([{ recipientId: 'lone', amount: 7777, isHuman: true, kind: 'external' }]);
    });
});

describe('distributeDividend — rounding (largest remainder, integer cents)', () => {
    it('10003 cents split across 33.33/33.33/33.34 (shares) sums exactly to 10003', () => {
        const result = distributeDividend(10003, [
            holder('a', 3333, true),
            holder('b', 3333, true),
            holder('c', 3334, true)
        ]);
        const sum = result.reduce((acc, r) => acc + r.amount, 0);
        expect(sum).toBe(10003);
        for (const r of result) expect(Number.isInteger(r.amount)).toBe(true);
    });

    it('seven equal holders dividing a non-divisible payout deterministically award leftover by index', () => {
        const result = distributeDividend(100, [
            holder('h0', 1, true),
            holder('h1', 1, true),
            holder('h2', 1, true),
            holder('h3', 1, true),
            holder('h4', 1, true),
            holder('h5', 1, true),
            holder('h6', 1, true)
        ]);
        const sum = result.reduce((acc, r) => acc + r.amount, 0);
        expect(sum).toBe(100);
        const amounts = result.map(r => r.amount);
        const min = Math.min(...amounts);
        const max = Math.max(...amounts);
        expect(max - min).toBeLessThanOrEqual(1);
        const extras = amounts.filter(a => a === max).length;
        expect(extras).toBe(2);
    });

    it('largest-remainder allocator is reproducible across calls (same input → same output)', () => {
        const make = () =>
            distributeDividend(101, [holder('a', 33, true), holder('b', 33, true), holder('c', 34, true)]);
        const r1 = make();
        const r2 = make();
        expect(r2).toEqual(r1);
    });

    it('total preserved for randomized awkward share splits and payouts', () => {
        const rng = new RandomNumberGenerator('largest-remainder-awkward');
        for (let trial = 0; trial < 200; trial++) {
            const n = 2 + Math.floor(rng.next() * 8);
            const holders: DividendHolder[] = [];
            let total = 0;
            for (let i = 0; i < n; i++) {
                const s = 1 + Math.floor(rng.next() * 13);
                holders.push(holder(`h-${i}`, s, true));
                total += s;
            }
            const payout = 1 + Math.floor(rng.next() * (total * 17));
            const result = distributeDividend(payout, holders);
            const sum = result.reduce((acc, r) => acc + r.amount, 0);
            expect(sum).toBe(payout);
        }
    });

    it('uses exact integer math when payout × shares exceeds Number.MAX_SAFE_INTEGER', () => {
        const a = 5_000_000_000;
        const b = 5_000_000_000;
        const payout = 10_000_000_000;
        expect(BigInt(a) * BigInt(payout)).toBe(50_000_000_000_000_000_000n);
        const result = distributeDividend(payout, [holder('x', a, true), holder('y', b, true)]);
        expect(result.reduce((acc, r) => acc + r.amount, 0)).toBe(payout);
        expect(result.find(r => r.recipientId === 'x')?.amount).toBe(5_000_000_000);
        expect(result.find(r => r.recipientId === 'y')?.amount).toBe(5_000_000_000);
    });
});

describe('distributeDividend — recipient classification (humanity flag)', () => {
    it('preserves isHuman flag from input holders', () => {
        const result = distributeDividend(1000, [holder('human', 50, true), holder('ai', 50, false)]);
        const h = result.find(r => r.recipientId === 'human')!;
        const a = result.find(r => r.recipientId === 'ai')!;
        expect(h.isHuman).toBe(true);
        expect(a.isHuman).toBe(false);
    });

    it('preserves kind discriminator (founder vs external)', () => {
        const result = distributeDividend(1000, [
            holder('founder-co', 50, true, 'founder'),
            holder('external-co', 50, false, 'external')
        ]);
        expect(result.find(r => r.recipientId === 'founder-co')?.kind).toBe('founder');
        expect(result.find(r => r.recipientId === 'external-co')?.kind).toBe('external');
    });

    it('mixed human/AI distribution: only the human portion can be summed for humanity nudge', () => {
        const result = distributeDividend(1000, [
            holder('human-1', 30, true),
            holder('ai', 40, false),
            holder('human-2', 30, true)
        ]);
        const sum = result.reduce((acc, r) => acc + r.amount, 0);
        expect(sum).toBe(1000);
        const humanSum = result.filter(r => r.isHuman).reduce((acc, r) => acc + r.amount, 0);
        const aiSum = result.filter(r => !r.isHuman).reduce((acc, r) => acc + r.amount, 0);
        expect(humanSum + aiSum).toBe(1000);
        expect(humanSum).toBeGreaterThan(0);
        expect(aiSum).toBeGreaterThan(0);
    });
});

describe('computeDividendHolders — share registry walk', () => {
    it('founder-only when no external stakes exist', () => {
        const payer = buildPayer({ sharesOutstanding: 1_000_000 });
        const result = computeDividendHolders(payer, [payer]);
        expect(result).toHaveLength(1);
        expect(result[0]).toMatchObject({
            id: 'payer',
            shares: 1_000_000,
            kind: 'founder'
        });
    });

    it('externals reduce founder share so total stays at sharesOutstanding', () => {
        const payer = buildPayer({ sharesOutstanding: 1_000_000, founderId: 'founder-A' });
        const buyerHuman = buildHolderCo('buyer-1', false, 'founder-A', 100_000);
        const buyerAI = buildHolderCo('buyer-2', true, 'founder-A', 50_000);
        const result = computeDividendHolders(payer, [payer, buyerHuman, buyerAI]);
        const total = result.reduce((acc, h) => acc + h.shares, 0);
        expect(total).toBe(1_000_000);
        const founder = result.find(h => h.kind === 'founder')!;
        expect(founder.shares).toBe(1_000_000 - 100_000 - 50_000);
        const ext1 = result.find(h => h.id === 'buyer-1')!;
        const ext2 = result.find(h => h.id === 'buyer-2')!;
        expect(ext1.isHuman).toBe(true);
        expect(ext2.isHuman).toBe(false);
    });

    it('omits founder when externals already hold all shares', () => {
        const payer = buildPayer({ sharesOutstanding: 100_000, founderId: 'founder-A' });
        const all = buildHolderCo('big-buyer', false, 'founder-A', 100_000);
        const result = computeDividendHolders(payer, [payer, all]);
        expect(result.every(h => h.kind !== 'founder')).toBe(true);
        expect(result.reduce((acc, h) => acc + h.shares, 0)).toBe(100_000);
    });

    it('zero stakes are dropped from the holder list', () => {
        const payer = buildPayer({ sharesOutstanding: 100_000, founderId: 'founder-A' });
        const empty = buildHolderCo('zero-buyer', false, 'founder-A', 0);
        const result = computeDividendHolders(payer, [payer, empty]);
        expect(result.find(h => h.id === 'zero-buyer')).toBeUndefined();
    });

    it('clamps over-allocated registry (defensive: corrupt state)', () => {
        const payer = buildPayer({ sharesOutstanding: 100_000, founderId: 'founder-A' });
        const huge = buildHolderCo('over-buyer', false, 'founder-A', 250_000);
        const result = computeDividendHolders(payer, [payer, huge]);
        const founder = result.find(h => h.kind === 'founder');
        expect(founder).toBeUndefined();
    });

    it('isHuman flag derives from !isAI on the holder company', () => {
        const payer = buildPayer({ sharesOutstanding: 1_000_000, founderId: 'founder-A', isAI: false });
        const aiPayer = buildPayer({ sharesOutstanding: 1_000_000, founderId: 'founder-AI', isAI: true });
        const r1 = computeDividendHolders(payer, [payer]);
        const r2 = computeDividendHolders(aiPayer, [aiPayer]);
        expect(r1[0].isHuman).toBe(true);
        expect(r2[0].isHuman).toBe(false);
    });

    it('feeds cleanly into distributeDividend for full-pipeline conservation', () => {
        const payer = buildPayer({ sharesOutstanding: 1_000_000, founderId: 'founder-A' });
        const buyer1 = buildHolderCo('buyer-1', false, 'founder-A', 333_333);
        const buyer2 = buildHolderCo('buyer-2', true, 'founder-A', 166_667);
        const holders = computeDividendHolders(payer, [payer, buyer1, buyer2]);
        const distributions = distributeDividend(123_457, holders);
        expect(distributions.reduce((acc, d) => acc + d.amount, 0)).toBe(123_457);
    });
});
