<script lang="ts">
    import {
        DEFAULT_TOY_DIAL,
        REAL_SIZES,
        schemeDisplayName,
        type SchemeId,
        SeededRandom,
        SHRINCS_FALLBACK_BYTES,
        falconScheme,
        mlDsaScheme,
        schnorrScheme,
        shrincsScheme,
        slhDsaScheme
    } from '#lib/core/index.js';
    import { DEMO_SEEDS } from './catalog/demoSeeds';
    import ExplainTip from './lab/ExplainTip.svelte';
    import PlotLegend from './lab/PlotLegend.svelte';
    import ToyBadge from './lab/ToyBadge.svelte';

    let mode = $state<'toy' | 'real'>('real');
    let scale = $state<'linear' | 'log'>('linear');

    interface SizeRow {
        label: string;
        signature: number;
        signatureMin?: number;
        publicKey: number;
        note?: string;
    }

    function toyRow(id: SchemeId, measure: () => { signatureUnits: number; publicKeyUnits: number }): SizeRow {
        const sizes = measure();
        return { label: schemeDisplayName(id), signature: sizes.signatureUnits, publicKey: sizes.publicKeyUnits };
    }

    const toyRows: SizeRow[] = [
        toyRow('schnorr', () => {
            const keys = schnorrScheme.generateKeys(new SeededRandom(DEMO_SEEDS.sizeBars));
            const signed = schnorrScheme.sign(keys.secret, 'size-demo', new SeededRandom(1));
            return schnorrScheme.measureSizes(signed.signature, keys.publicKey);
        }),
        toyRow('slh-dsa', () => {
            const keys = slhDsaScheme.generateKeys(new SeededRandom(DEMO_SEEDS.sizeBars + 1));
            const signed = slhDsaScheme.sign(keys.secret, 'size-demo', new SeededRandom(1));
            return slhDsaScheme.measureSizes(signed.signature, keys.publicKey);
        }),
        toyRow('shrincs', () => {
            const keys = shrincsScheme.generateKeys(new SeededRandom(DEMO_SEEDS.sizeBars + 2));
            const signed = shrincsScheme.sign(keys.secret, 'size-demo', new SeededRandom(1));
            return shrincsScheme.measureSizes(signed.signature, keys.publicKey);
        }),
        toyRow('ml-dsa', () => {
            const keys = mlDsaScheme.generateKeys(new SeededRandom(DEMO_SEEDS.sizeBars + 3));
            const signed = mlDsaScheme.sign(keys.secret, 'size-demo', new SeededRandom(1));
            return mlDsaScheme.measureSizes(signed.signature, keys.publicKey);
        }),
        toyRow('falcon', () => {
            const keys = falconScheme.generateKeys(new SeededRandom(DEMO_SEEDS.sizeBars + 4));
            const signed = falconScheme.sign(keys.secret, 'size-demo', new SeededRandom(1));
            return falconScheme.measureSizes(signed.signature, keys.publicKey);
        })
    ];

    const realRows: SizeRow[] = REAL_SIZES.map(entry => ({
        label: entry.label,
        signature: entry.signatureBytesMax ?? entry.signatureBytes,
        signatureMin: entry.signatureBytesMax ? entry.signatureBytes : undefined,
        publicKey: entry.publicKeyBytes,
        note:
            entry.schemeId === 'shrincs'
                ? `stateful 548–4,619 B · fallback ${SHRINCS_FALLBACK_BYTES.toLocaleString()} B`
                : entry.note
    }));

    const SCHNORR_REAL_TOTAL = 64 + 32;

    const rows = $derived(mode === 'toy' ? toyRows : realRows);
    const maxValue = $derived(Math.max(...rows.flatMap(row => [row.signature, row.publicKey]), 1));

    function widthPct(val: number): number {
        if (scale === 'log') {
            const num = Math.log10(Math.max(val, 1) + 1);
            const den = Math.log10(maxValue + 1);
            return Math.min(100, Math.max(8, (num / den) * 100));
        }
        return Math.min(100, (val / maxValue) * 100);
    }

    function sigText(row: SizeRow): string {
        if (mode === 'real' && row.signatureMin !== undefined) {
            return `sig ${row.signatureMin.toLocaleString()}–${row.signature.toLocaleString()} B`;
        }
        return `sig ${row.signature.toLocaleString()}${mode === 'real' ? ' B' : ''}`;
    }

    function totalSummary(row: SizeRow): string {
        if (mode !== 'real') return '';
        if (row.signatureMin !== undefined) {
            const minTot = row.signatureMin + row.publicKey;
            const maxTot = row.signature + row.publicKey;
            const minMult = Math.round(minTot / SCHNORR_REAL_TOTAL);
            const maxMult = Math.round(maxTot / SCHNORR_REAL_TOTAL);
            return `${minTot.toLocaleString()}–${maxTot.toLocaleString()} B (${minMult}–${maxMult}× Schnorr)`;
        }
        const tot = row.signature + row.publicKey;
        const mult = tot === SCHNORR_REAL_TOTAL ? '1× baseline' : `${Math.round(tot / SCHNORR_REAL_TOTAL)}× Schnorr`;
        return `${tot.toLocaleString()} B total (${mult})`;
    }

    const legend = [
        { label: 'Signature size', color: '#5eead4' },
        { label: 'Public key size', color: '#fbbf24' }
    ];
</script>

<div class="bars" data-testid="size-bars">
    <header class="head">
        <ToyBadge />
        <h3>Size bars</h3>
        <ExplainTip
            text="Toy units are teaching counts. Real mode shows approximate byte sizes from standards and the SHRINCS draft BIP."
            testid="size-bars-tip"
        />
    </header>

    <div class="controls-row">
        <div class="toggle" role="group" aria-label="Toy or real sizes">
            <button
                type="button"
                class:active={mode === 'toy'}
                data-testid="size-bars-toy"
                onclick={() => (mode = 'toy')}
            >
                Toy
            </button>
            <span class="real-toggle">
                <button
                    type="button"
                    class:active={mode === 'real'}
                    data-testid="size-bars-real"
                    onclick={() => (mode = 'real')}
                >
                    Real
                </button>
                <ExplainTip
                    text="Display-only figures: BIP-340 Schnorr, SLH-DSA-128s / SPHINCS+ (FIPS 205), ML-DSA-44 / Dilithium (FIPS 204), Falcon-512 / FN-DSA (FIPS 206 pending), SHRINCS draft (incl. 5,777 B fallback)."
                    testid="size-bars-real-tip"
                />
            </span>
        </div>

        <div class="toggle" role="group" aria-label="Bar scale">
            <button
                type="button"
                class:active={scale === 'linear'}
                data-testid="size-bars-linear"
                onclick={() => (scale = 'linear')}
            >
                Linear
            </button>
            <button
                type="button"
                class:active={scale === 'log'}
                data-testid="size-bars-log"
                onclick={() => (scale = 'log')}
                title="Log scale makes small classical signatures and public keys easier to compare side-by-side."
            >
                Log scale
            </button>
        </div>
    </div>

    <PlotLegend items={legend} testid="size-bars-legend" />

    <ul class="list">
        {#each rows as row (row.label)}
            <li data-testid={`size-bar-${row.label}`}>
                <div class="row-head">
                    <span class="name">{row.label}</span>
                    {#if mode === 'real'}
                        <span class="total-badge">{totalSummary(row)}</span>
                    {/if}
                </div>
                <div class="track">
                    {#if mode === 'real' && row.signatureMin !== undefined}
                        <div
                            class="fill sig range-max"
                            style="width: {widthPct(row.signature)}%"
                            title={`Stateful signature range ${row.signatureMin}–${row.signature} B`}
                        >
                            <div
                                class="range-min"
                                style="width: {Math.round(
                                    (widthPct(row.signatureMin) / Math.max(widthPct(row.signature), 1)) * 100
                                )}%"
                            ></div>
                            <span class="sig-label">{sigText(row)}</span>
                        </div>
                    {:else}
                        <div
                            class="fill sig"
                            style="width: {widthPct(row.signature)}%"
                            title={`Signature ${row.signature}`}
                        >
                            <span>{sigText(row)}</span>
                        </div>
                    {/if}
                </div>
                <div class="track">
                    <div
                        class="fill pk"
                        style="width: {widthPct(row.publicKey)}%"
                        title={`Public key ${row.publicKey}`}
                    >
                        <span>pk {row.publicKey.toLocaleString()}{mode === 'real' ? ' B' : ''}</span>
                    </div>
                </div>
                {#if mode === 'real' && row.note}
                    <p class="row-note">{row.note}</p>
                {/if}
            </li>
        {/each}
    </ul>

    <p class="status" data-testid="size-bars-status">
        Showing {mode === 'toy'
            ? `toy units from measureSizes() · dial hashBits=${DEFAULT_TOY_DIAL.hashBits}`
            : `real-world byte estimates (${scale} scale)`}.
    </p>
</div>

<style>
    .bars {
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
    }
    .head {
        display: flex;
        align-items: center;
        gap: 0.5rem;
    }
    .head h3 {
        margin: 0;
        font-size: 1.05rem;
    }
    .controls-row {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        gap: 0.5rem;
        align-items: center;
    }
    .toggle {
        display: inline-flex;
        gap: 0.35rem;
        align-items: center;
    }
    .real-toggle {
        display: inline-flex;
        align-items: center;
        gap: 0.15rem;
    }
    button {
        display: inline-flex;
        align-items: center;
        min-height: 40px;
        padding: 0.3rem 0.7rem;
        border-radius: 0.35rem;
        border: 1px solid #475569;
        background: #1e293b;
        color: #e2e8f0;
        font-size: 0.82rem;
        font-weight: 600;
        cursor: pointer;
        touch-action: manipulation;
    }
    button.active {
        border-color: var(--game-accent-400);
        background: var(--game-accent-800);
        color: #ecfeff;
    }
    button:focus-visible {
        outline: 2px solid var(--game-accent-400);
        outline-offset: 2px;
    }
    .list {
        list-style: none;
        margin: 0;
        padding: 0;
        display: flex;
        flex-direction: column;
        gap: 0.8rem;
    }
    .row-head {
        display: flex;
        justify-content: space-between;
        align-items: baseline;
        gap: 0.5rem;
        flex-wrap: wrap;
        margin-bottom: 0.25rem;
    }
    .name {
        font-weight: 700;
        font-size: 0.86rem;
        color: #e2e8f0;
    }
    .total-badge {
        font-size: 0.74rem;
        font-weight: 600;
        color: #94a3b8;
        font-variant-numeric: tabular-nums;
    }
    .track {
        height: 1.45rem;
        margin-bottom: 0.25rem;
        background: #0f172a;
        border-radius: 0.25rem;
        overflow: hidden;
        border: 1px solid #334155;
    }
    .fill {
        height: 100%;
        display: flex;
        align-items: center;
        min-width: 4.5rem;
        padding: 0 0.45rem;
        font-size: 0.7rem;
        font-weight: 700;
        white-space: nowrap;
        position: relative;
    }
    .fill.sig {
        background: #5eead4;
        color: #042f2e;
    }
    .fill.sig.range-max {
        background: color-mix(in srgb, #5eead4 58%, #0f172a);
        color: #ecfeff;
        padding: 0;
    }
    .range-min {
        position: absolute;
        inset: 0 auto 0 0;
        background: #5eead4;
    }
    .sig-label {
        position: relative;
        z-index: 1;
        padding: 0 0.45rem;
        color: #042f2e;
        text-shadow: 0 0 6px rgba(94, 234, 212, 0.7);
    }
    .fill.pk {
        background: #fbbf24;
        color: #422006;
    }
    .row-note {
        margin: 0.15rem 0 0;
        font-size: 0.72rem;
        color: #64748b;
    }
    .status {
        margin: 0;
        font-size: 0.85rem;
        color: #94a3b8;
    }
</style>
