<script lang="ts">
    import type { SchemeId } from '#lib/core/index.js';

    interface Props {
        schemeId: SchemeId;
        caption: string;
    }

    let { schemeId, caption }: Props = $props();
</script>

<figure class="picture" data-testid={`scheme-card-picture-${schemeId}`}>
    <div class="canvas" aria-hidden="true">
        {#if schemeId === 'slh-dsa'}
            <svg viewBox="0 0 280 150" role="presentation">
                <text x="140" y="14" text-anchor="middle" class="label">Public root (your public key)</text>
                <rect x="118" y="20" width="44" height="22" rx="4" class="node root" />
                <text x="140" y="35" text-anchor="middle" class="node-text">root</text>

                <line x1="140" y1="42" x2="90" y2="58" class="edge" />
                <line x1="140" y1="42" x2="190" y2="58" class="edge" />
                <rect x="68" y="58" width="44" height="20" rx="4" class="node" />
                <rect x="168" y="58" width="44" height="20" rx="4" class="node" />
                <text x="90" y="72" text-anchor="middle" class="node-text">node</text>
                <text x="190" y="72" text-anchor="middle" class="node-text">node</text>

                <line x1="90" y1="78" x2="50" y2="96" class="edge" />
                <line x1="90" y1="78" x2="110" y2="96" class="edge" />
                <line x1="190" y1="78" x2="170" y2="96" class="edge" />
                <line x1="190" y1="78" x2="230" y2="96" class="edge" />

                {#each [40, 100, 160, 220] as x, i}
                    <g transform={`translate(${x}, 96)`}>
                        <rect x="-14" y="0" width="28" height="40" rx="3" class="ladder" />
                        <line x1="-8" y1="10" x2="8" y2="10" class="rung" />
                        <line x1="-8" y1="20" x2="8" y2="20" class="rung" />
                        <line x1="-8" y1="30" x2="8" y2="30" class="rung" />
                        <text x="0" y="52" text-anchor="middle" class="tiny">ladder {i + 1}</text>
                    </g>
                {/each}
            </svg>
        {:else if schemeId === 'schnorr'}
            <svg viewBox="0 0 280 120" role="presentation">
                <text x="70" y="28" text-anchor="middle" class="label">Secret s (hidden)</text>
                <rect x="30" y="36" width="80" height="36" rx="6" class="node secret" />
                <text x="70" y="58" text-anchor="middle" class="node-text">••••</text>

                <path d="M120 54 H150" class="edge" marker-end="url(#arrow)" />
                <text x="140" y="46" text-anchor="middle" class="tiny">g^s</text>

                <text x="210" y="28" text-anchor="middle" class="label">Public point</text>
                <rect x="170" y="36" width="80" height="36" rx="6" class="node root" />
                <text x="210" y="58" text-anchor="middle" class="node-text">g^s</text>

                <text x="140" y="100" text-anchor="middle" class="tiny">
                    Easy: s → public. Hard classically: public → s
                </text>
                <defs>
                    <marker id="arrow" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
                        <path d="M0,0 L6,3 L0,6 Z" fill="#5eead4" />
                    </marker>
                </defs>
            </svg>
        {:else if schemeId === 'shrincs'}
            <svg viewBox="0 0 280 130" role="presentation">
                <text x="90" y="18" text-anchor="middle" class="label">Ticket book</text>
                {#each [0, 1, 2, 3, 4] as i}
                    <rect
                        x={40 + i * 22}
                        y="28"
                        width="18"
                        height="28"
                        rx="3"
                        class={i < 2 ? 'ladder used' : 'ladder'}
                    />
                {/each}
                <text x="90" y="72" text-anchor="middle" class="tiny">used → next → …</text>

                <path d="M160 42 H190" class="edge" />
                <text x="230" y="18" text-anchor="middle" class="label">Fallback</text>
                <rect x="190" y="28" width="70" height="50" rx="6" class="node root" />
                <text x="225" y="50" text-anchor="middle" class="node-text">large</text>
                <text x="225" y="64" text-anchor="middle" class="node-text">stateless</text>
                <text x="140" y="110" text-anchor="middle" class="tiny">
                    Track tickets; if unsure, use the big fallback
                </text>
            </svg>
        {:else if schemeId === 'ml-dsa'}
            <svg viewBox="0 0 280 120" role="presentation">
                <text x="70" y="24" text-anchor="middle" class="label">Candidate response</text>
                <rect x="25" y="32" width="90" height="40" rx="6" class="node" />
                <text x="70" y="56" text-anchor="middle" class="node-text">z = noisy</text>

                <text x="140" y="52" text-anchor="middle" class="tiny">reject?</text>
                <path d="M120 52 H155" class="edge" />

                <text x="220" y="24" text-anchor="middle" class="label">Published</text>
                <rect x="175" y="32" width="90" height="40" rx="6" class="node root" />
                <text x="220" y="56" text-anchor="middle" class="node-text">safe z</text>

                <text x="140" y="100" text-anchor="middle" class="tiny">
                    Rejection drops samples that would leak the secret
                </text>
            </svg>
        {:else}
            <svg viewBox="0 0 280 120" role="presentation">
                <text x="90" y="24" text-anchor="middle" class="label">Good secret basis</text>
                <circle cx="70" cy="60" r="6" class="dot short" />
                <circle cx="95" cy="48" r="5" class="dot short" />
                <circle cx="110" cy="70" r="5" class="dot short" />
                <text x="90" y="95" text-anchor="middle" class="tiny">short vectors</text>

                <text x="210" y="24" text-anchor="middle" class="label">Weak public basis</text>
                <circle cx="190" cy="55" r="9" class="dot long" />
                <circle cx="220" cy="70" r="10" class="dot long" />
                <circle cx="235" cy="48" r="8" class="dot long" />
                <text x="210" y="95" text-anchor="middle" class="tiny">long / forgeable</text>
            </svg>
        {/if}
    </div>
    <figcaption class="caption">{caption}</figcaption>
</figure>

<style>
    .picture {
        margin: 0;
        border-radius: 0.5rem;
        border: 1px solid #334155;
        background: #0f172a;
        overflow: hidden;
    }
    .canvas {
        padding: 0.65rem 0.5rem 0.25rem;
    }
    .canvas svg {
        width: 100%;
        height: auto;
        display: block;
    }
    .caption {
        margin: 0;
        padding: 0.55rem 0.75rem 0.7rem;
        font-size: 0.85rem;
        line-height: 1.4;
        color: #cbd5e1;
        border-top: 1px solid #1e293b;
    }
    .canvas :global(.label) {
        fill: #94a3b8;
        font-size: 9px;
        font-weight: 600;
    }
    .canvas :global(.tiny) {
        fill: #64748b;
        font-size: 8px;
    }
    .canvas :global(.node-text) {
        fill: #ecfeff;
        font-size: 9px;
        font-weight: 700;
    }
    .canvas :global(.node) {
        fill: #1e293b;
        stroke: #64748b;
        stroke-width: 1.25;
    }
    .canvas :global(.node.root) {
        fill: #134e4a;
        stroke: #5eead4;
    }
    .canvas :global(.node.secret) {
        fill: #312e81;
        stroke: #a5b4fc;
    }
    .canvas :global(.edge) {
        stroke: #5eead4;
        stroke-width: 1.5;
        fill: none;
    }
    .canvas :global(.ladder) {
        fill: #134e4a;
        stroke: #5eead4;
        stroke-width: 1.25;
    }
    .canvas :global(.ladder.used) {
        fill: #334155;
        stroke: #64748b;
    }
    .canvas :global(.rung) {
        stroke: #fbbf24;
        stroke-width: 1.5;
    }
    .canvas :global(.dot.short) {
        fill: #5eead4;
    }
    .canvas :global(.dot.long) {
        fill: #f87171;
    }
</style>
