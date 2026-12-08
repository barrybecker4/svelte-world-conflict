<script lang="ts">
    import {
        averageSecretEstimate,
        DEFAULT_TOY_DIAL,
        ML_DSA_BETA,
        ML_DSA_GAMMA,
        mlDsaScheme,
        SeededRandom,
        type MlDsaSignature,
        type MlDsaVec2
    } from '#lib/core/index.js';
    import { DEMO_SEEDS } from './catalog/demoSeeds';
    import ExplainTip from './lab/ExplainTip.svelte';
    import PlotLegend from './lab/PlotLegend.svelte';
    import ToyBadge from './lab/ToyBadge.svelte';

    const bound = ML_DSA_GAMMA - ML_DSA_BETA;
    const size = 280;
    const origin = size / 2;
    const scale = 10;

    let rejectionEnabled = $state(true);

    const legend = [
        { label: 'Accepted z', color: '#5eead4', pattern: 'dot' as const },
        { label: 'Safe box', color: '#94a3b8', pattern: 'dashed' as const },
        { label: 'Attacker estimate', color: '#f87171' },
        { label: 'True secret', color: '#fbbf24' }
    ];

    function collect(rejection: boolean) {
        const dial = {
            ...DEFAULT_TOY_DIAL,
            lattice: { ...DEFAULT_TOY_DIAL.lattice, rejectionEnabled: rejection }
        };
        const keys = mlDsaScheme.generateKeys(new SeededRandom(DEMO_SEEDS.zCloud), dial);
        const samples: Array<{ challenge: number; response: MlDsaVec2 }> = [];
        const points: MlDsaVec2[] = [];
        const random = new SeededRandom(100);
        for (let index = 0; index < 40; index++) {
            const signed = mlDsaScheme.sign(keys.secret, `z${index}`, random);
            const signature = signed.signature as MlDsaSignature;
            samples.push({ challenge: signature.challenge, response: signature.response });
            points.push(signature.response);
        }
        const estimate = averageSecretEstimate(samples);
        const secret = keys.secret.secretVector;
        return { points, estimate, secret };
    }

    const view = $derived(collect(rejectionEnabled));
    const status = $derived.by(() => {
        const estimateNorm = Math.hypot(view.estimate[0], view.estimate[1]);
        if (rejectionEnabled) {
            return `Rejection on — estimate near origin (norm ${estimateNorm.toFixed(2)}).`;
        }
        return `Rejection off — estimate drifts toward the secret (norm ${estimateNorm.toFixed(2)}).`;
    });

    function px(vector: MlDsaVec2): { x: number; y: number } {
        return {
            x: origin + vector[0] * scale,
            y: origin - vector[1] * scale
        };
    }

    const secretPx = $derived(px(view.secret));
    const estimatePx = $derived(px(view.estimate));
</script>

<div class="plot" data-testid="z-cloud-plot">
    <header class="head">
        <ToyBadge />
        <h3>z-cloud (ML-DSA)</h3>
        <ExplainTip
            text="Without rejection sampling, averaging c·z recovers the secret. With rejection on, accepted z look random inside the safe box."
            testid="z-cloud-tip"
        />
    </header>

    <label class="toggle">
        <input type="checkbox" data-testid="z-cloud-rejection" bind:checked={rejectionEnabled} />
        Rejection sampling
        <ExplainTip text="Abort and retry when the response would leak the secret." testid="z-cloud-rejection-tip" />
    </label>

    <svg viewBox="0 0 {size} {size}" role="img" aria-label="ML-DSA response cloud">
        <text x="8" y="16" class="axis">z₁</text>
        <text x={size - 24} y={size - 8} class="axis">z₀</text>
        <line x1="0" y1={origin} x2={size} y2={origin} class="axis-line" />
        <line x1={origin} y1="0" x2={origin} y2={size} class="axis-line" />
        <rect
            x={origin - bound * scale}
            y={origin - bound * scale}
            width={bound * 2 * scale}
            height={bound * 2 * scale}
            class="safe"
            data-testid="z-cloud-safe-box"
        />
        <text x={origin - bound * scale} y={origin - bound * scale - 6} class="axis">safe box</text>
        {#each view.points as point, index}
            {@const p = px(point)}
            <circle cx={p.x} cy={p.y} r="3" class="accepted" data-testid={`z-cloud-point-${index}`} />
        {/each}
        <circle cx={secretPx.x} cy={secretPx.y} r="5" class="secret" data-testid="z-cloud-secret" />
        <text x={secretPx.x + 6} y={secretPx.y} class="label">secret</text>
        <circle cx={estimatePx.x} cy={estimatePx.y} r="5" class="estimate" data-testid="z-cloud-estimate" />
        <text x={estimatePx.x + 6} y={estimatePx.y + 10} class="label estimate-label">estimate</text>
    </svg>

    <PlotLegend items={legend} testid="z-cloud-legend" />
    <p class="status" data-testid="z-cloud-status" aria-live="polite">{status}</p>
</div>

<style>
    .plot {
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
        align-items: center;
        gap: 0.35rem;
        min-height: 44px;
        color: #e2e8f0;
        font-weight: 600;
    }
    svg {
        width: 100%;
        max-width: 320px;
        background: #0f172a;
        border-radius: 0.5rem;
        border: 1px solid #334155;
    }
    .axis {
        fill: #94a3b8;
        font-size: 11px;
    }
    .axis-line {
        stroke: #334155;
    }
    .safe {
        fill: transparent;
        stroke: #94a3b8;
        stroke-dasharray: 4 3;
    }
    .accepted {
        fill: #5eead4;
    }
    .secret {
        fill: #fbbf24;
    }
    .estimate {
        fill: #f87171;
    }
    .label {
        fill: #e2e8f0;
        font-size: 10px;
    }
    .estimate-label {
        fill: #fecaca;
    }
    .status {
        margin: 0;
        font-size: 0.85rem;
        color: #94a3b8;
    }
</style>
