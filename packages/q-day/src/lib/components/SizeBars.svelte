<script lang="ts">
    import {
        DEFAULT_TOY_DIAL,
        REAL_SIZES,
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

    function toyRow(label: string, measure: () => { signatureUnits: number; publicKeyUnits: number }) {
        const sizes = measure();
        return { label, signature: sizes.signatureUnits, publicKey: sizes.publicKeyUnits };
    }

    const toyRows = [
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

    const realRows = REAL_SIZES.map(entry => ({
        label: entry.label,
        signature: entry.signatureBytesMax ?? entry.signatureBytes,
        publicKey: entry.publicKeyBytes,
        note: entry.schemeId === 'shrincs' ? `fallback ${SHRINCS_FALLBACK_BYTES} B` : entry.note
    }));

    const rows = $derived(mode === 'toy' ? toyRows : realRows);
    const maxValue = $derived(Math.max(...rows.flatMap(row => [row.signature, row.publicKey]), 1));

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

    <div class="toggle" role="group" aria-label="Toy or real sizes">
        <button type="button" class:active={mode === 'toy'} data-testid="size-bars-toy" onclick={() => (mode = 'toy')}>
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
                text="Display-only figures for BIP340, FIPS 204/205, Falcon-512, and SHRINCS draft sizes."
                testid="size-bars-real-tip"
            />
        </span>
    </div>

    <PlotLegend items={legend} testid="size-bars-legend" />

    <ul class="list">
        {#each rows as row (row.label)}
            <li data-testid={`size-bar-${row.label}`}>
                <div class="name">{row.label}</div>
                <div class="track">
                    <div
                        class="fill sig"
                        style="width: {(row.signature / maxValue) * 100}%"
                        title={`Signature ${row.signature}`}
                    >
                        <span>sig {row.signature}{mode === 'real' ? ' B' : ''}</span>
                    </div>
                </div>
                <div class="track">
                    <div
                        class="fill pk"
                        style="width: {(row.publicKey / maxValue) * 100}%"
                        title={`Public key ${row.publicKey}`}
                    >
                        <span>pk {row.publicKey}{mode === 'real' ? ' B' : ''}</span>
                    </div>
                </div>
            </li>
        {/each}
    </ul>

    <p class="status" data-testid="size-bars-status">
        Showing {mode === 'toy' ? 'toy units from measureSizes()' : 'real-world byte estimates'}
        {mode === 'real' ? ` · dial hashBits=${DEFAULT_TOY_DIAL.hashBits}` : ''}.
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
        min-height: 44px;
        padding: 0.35rem 0.75rem;
        border-radius: 0.35rem;
        border: 1px solid #475569;
        background: #1e293b;
        color: #e2e8f0;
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
        gap: 0.75rem;
    }
    .name {
        font-weight: 700;
        font-size: 0.85rem;
        color: #e2e8f0;
        margin-bottom: 0.25rem;
    }
    .track {
        height: 1.4rem;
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
        min-width: 3rem;
        padding: 0 0.4rem;
        font-size: 0.7rem;
        font-weight: 700;
        white-space: nowrap;
    }
    .fill.sig {
        background: #5eead4;
        color: #042f2e;
    }
    .fill.pk {
        background: #fbbf24;
        color: #422006;
    }
    .status {
        margin: 0;
        font-size: 0.85rem;
        color: #94a3b8;
    }
</style>
