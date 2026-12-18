<script lang="ts">
    import ToyBadge from '#lib/components/lab/ToyBadge.svelte';
    import { effectiveMigrationCostBytes, migrationCostBytes } from '#lib/core/coop/fit.js';
    import { REAL_SIZES, SHRINCS_FALLBACK_BYTES } from '#lib/core/sizes/realSizes.js';
    import { schemeDisplayName } from '#lib/core/displayNames.js';
    import type { SchemeId } from '#lib/core/types.js';

    interface Props {
        schemeHealth: Record<SchemeId, number>;
        healthCostThreshold: number | null;
        onClose?: () => void;
    }

    let { schemeHealth, healthCostThreshold, onClose }: Props = $props();

    interface GuideRow {
        id: SchemeId;
        name: string;
        family: string;
        stateModel: string;
        bestFor: string;
        watchOut: string;
    }

    const GUIDE_ROWS: GuideRow[] = [
        {
            id: 'slh-dsa',
            name: schemeDisplayName('slh-dsa'),
            family: 'Hash-based (FIPS 205)',
            stateModel: 'Stateless',
            bestFor: 'Cold vaults — conservative security, tiny 32 B public key.',
            watchOut: 'Huge signatures eat most of an epoch’s block-byte budget.'
        },
        {
            id: 'shrincs',
            name: 'SHRINCS',
            family: 'Hash-based (draft BIP 363)',
            stateModel: 'Stateful or stateless',
            bestFor: 'Hardware wallets — compact when state is tracked cleanly.',
            watchOut:
                'Use stateless signing if the ticket counter is uncertain. The TOY base cost is a midpoint, not a real signature size.'
        },
        {
            id: 'ml-dsa',
            name: schemeDisplayName('ml-dsa'),
            family: 'Lattice (FIPS 204)',
            stateModel: 'Stateless',
            bestFor: 'Exchange hot wallets & multisig treasuries — balanced speed and size.',
            watchOut: 'Larger public keys than hash schemes; lattice news dips health.'
        },
        {
            id: 'falcon',
            name: schemeDisplayName('falcon'),
            family: 'Lattice (FIPS 206 pending)',
            stateModel: 'Stateless',
            bestFor: 'Lightning-style wallets — smallest of the NIST lattice signatures here.',
            watchOut: 'Delicate Gaussian sampler raises implementation risk.'
        }
    ];

    const schnorrSize = REAL_SIZES.find(entry => entry.schemeId === 'schnorr');

    function realSizeFor(id: SchemeId) {
        return REAL_SIZES.find(entry => entry.schemeId === id);
    }

    function sizeLine(id: SchemeId): string {
        const size = realSizeFor(id);
        if (!size) return '';
        if (id === 'shrincs' && size.signatureBytesMax) {
            return `${size.label}: sig ${size.signatureBytes.toLocaleString()}–${size.signatureBytesMax.toLocaleString()} B · fallback ${SHRINCS_FALLBACK_BYTES.toLocaleString()} B · PK ${size.publicKeyBytes} B`;
        }
        return `${size.label}: sig ${size.signatureBytes.toLocaleString()} B · PK ${size.publicKeyBytes.toLocaleString()} B`;
    }
</script>

<aside class="cheat-sheet" data-testid="scheme-cheat-sheet" aria-label="Post-quantum scheme cheat sheet">
    <div class="sheet-head">
        <div class="sheet-title">
            <h4>Scheme guide</h4>
            <ToyBadge />
            <span class="sub">TOY costs and fit. None of these four options is active on Bitcoin.</span>
        </div>
        {#if onClose}
            <button type="button" class="close-btn" onclick={onClose} aria-label="Close scheme guide">Hide</button>
        {/if}
    </div>

    {#if schnorrSize}
        <p class="baseline" data-testid="scheme-guide-schnorr-baseline">
            Baseline contrast: <strong>{schnorrSize.label}</strong> is {schnorrSize.signatureBytes} B sig /
            {schnorrSize.publicKeyBytes} B pk. SLH-DSA-128s (SPHINCS+) signatures are about 123× larger — the core migration
            lesson. A powerful enough quantum computer could forge spends from exposed keys.
        </p>
    {/if}

    <div class="grid">
        {#each GUIDE_ROWS as row (row.id)}
            {@const size = realSizeFor(row.id)}
            {@const health = schemeHealth[row.id] ?? 100}
            {@const baseCost = migrationCostBytes(row.id)}
            {@const effCost = effectiveMigrationCostBytes(row.id, health, healthCostThreshold)}
            <div class="card">
                <div class="card-top">
                    <strong>{row.name}</strong>
                    <span class="pill" class:stateful={row.id === 'shrincs'}>{row.stateModel}</span>
                </div>
                <p class="family">{row.family}</p>
                <div class="stats">
                    <span>
                        Before role discounts: <strong>{effCost.toLocaleString()} B</strong>{#if effCost > baseCost}
                            <em class="inflated"> (↑ health)</em>
                        {/if}
                    </span>
                    {#if size}
                        <span data-testid={`scheme-guide-size-${row.id}`}>{sizeLine(row.id)}</span>
                        {#if row.id !== 'shrincs'}<span class="note">{size.note}</span>{/if}
                    {/if}
                </div>
                <p class="best"><strong>Strong for:</strong> {row.bestFor}</p>
                <p class="risk"><strong>Watch out:</strong> {row.watchOut}</p>
            </div>
        {/each}
    </div>
</aside>

<style>
    .cheat-sheet {
        padding: 0.85rem 1rem;
        border-radius: 0.6rem;
        border: 1px solid color-mix(in srgb, var(--game-accent-500) 40%, #334155);
        background: color-mix(in srgb, #0f172a 92%, var(--game-accent-950, #042f2e));
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
    }
    .sheet-head {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 0.5rem;
        flex-wrap: wrap;
    }
    .sheet-title {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        flex-wrap: wrap;
    }
    h4 {
        margin: 0;
        font-size: 0.95rem;
        color: var(--game-accent-200);
    }
    .sub {
        font-size: 0.78rem;
        color: #94a3b8;
    }
    .baseline {
        margin: 0;
        font-size: 0.78rem;
        line-height: 1.4;
        color: #cbd5e1;
        padding: 0.45rem 0.55rem;
        border-radius: 0.4rem;
        border: 1px solid #334155;
        background: #0b1220;
    }
    .baseline strong {
        color: #f8fafc;
    }
    .close-btn {
        min-height: 36px;
        padding: 0.25rem 0.65rem;
        border-radius: 0.35rem;
        border: 1px solid #475569;
        background: #1e293b;
        color: #e2e8f0;
        font-size: 0.8rem;
        cursor: pointer;
    }
    .close-btn:focus-visible {
        outline: 2px solid var(--game-accent-400);
        outline-offset: 2px;
    }
    .grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(13.5rem, 1fr));
        gap: 0.65rem;
    }
    .card {
        padding: 0.65rem 0.75rem;
        border-radius: 0.45rem;
        border: 1px solid #334155;
        background: #0b1220;
        display: flex;
        flex-direction: column;
        gap: 0.3rem;
        font-size: 0.78rem;
        color: #cbd5e1;
    }
    .card-top {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 0.35rem;
    }
    .card-top strong {
        font-size: 0.9rem;
        color: #f8fafc;
    }
    .pill {
        font-size: 0.68rem;
        padding: 0.1rem 0.4rem;
        border-radius: 999px;
        background: color-mix(in srgb, #14b8a6 18%, #0f172a);
        color: #5eead4;
        border: 1px solid color-mix(in srgb, #14b8a6 45%, transparent);
    }
    .pill.stateful {
        background: color-mix(in srgb, #f59e0b 18%, #0f172a);
        color: #fcd34d;
        border-color: color-mix(in srgb, #f59e0b 45%, transparent);
    }
    .family {
        margin: 0;
        color: #94a3b8;
        font-size: 0.72rem;
    }
    .stats {
        display: flex;
        flex-direction: column;
        gap: 0.1rem;
        color: #94a3b8;
        font-size: 0.74rem;
        padding: 0.25rem 0;
        border-top: 1px solid #1e293b;
        border-bottom: 1px solid #1e293b;
    }
    .stats strong {
        color: var(--game-accent-200);
    }
    .note {
        color: #64748b;
        font-size: 0.7rem;
    }
    .inflated {
        color: #fca5a5;
        font-style: normal;
    }
    .best,
    .risk {
        margin: 0;
        line-height: 1.35;
    }
    .best strong {
        color: #5eead4;
    }
    .risk strong {
        color: #fbbf24;
    }
</style>
