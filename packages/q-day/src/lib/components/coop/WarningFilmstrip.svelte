<script lang="ts">
    import type { CoopState } from '#lib/core/coop/types.js';
    import { WARNING_ACTS, getWarningSign, warningsSeen } from '#lib/core/coop/warnings.js';
    import { openWarning, warningUi } from '#lib/coop/warningUi.svelte.js';

    interface Props {
        coop: CoopState;
        compact?: boolean;
    }

    let { coop, compact = false }: Props = $props();

    const seen = $derived(warningsSeen(coop).map(id => getWarningSign(id)));
</script>

{#if seen.length > 0}
    <div
        class="filmstrip"
        class:compact
        data-testid="warning-filmstrip"
        aria-label="Q-Day warning signs seen this run"
    >
        <span class="label">Warning signs</span>
        <div class="thumbs">
            {#each seen as sign (sign.id)}
                {@const act = WARNING_ACTS[sign.act]}
                <button
                    type="button"
                    class="thumb act-{sign.actIndex}"
                    class:active={warningUi.focusedId === sign.id}
                    title={`${act.shortLabel}: ${sign.headline}`}
                    aria-label={`Open warning: ${sign.headline}`}
                    data-testid={`warning-thumb-${sign.id}`}
                    onclick={() => openWarning(sign.id)}
                >
                    <img src={sign.imagePath} alt="" width="72" height="40" loading="lazy" />
                    <span class="cap">{act.shortLabel}</span>
                </button>
            {/each}
        </div>
    </div>
{/if}

<style>
    .filmstrip {
        display: flex;
        flex-direction: column;
        gap: 0.35rem;
        margin-top: 0.35rem;
    }
    .label {
        font-size: 0.65rem;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        color: #94a3b8;
    }
    .thumbs {
        display: flex;
        flex-wrap: wrap;
        gap: 0.35rem;
    }
    .thumb {
        display: flex;
        flex-direction: column;
        gap: 0.15rem;
        width: 4.6rem;
        padding: 0.2rem;
        border-radius: 0.35rem;
        border: 1px solid #334155;
        background: color-mix(in srgb, #0f172a 85%, transparent);
        cursor: pointer;
        text-align: left;
        color: #cbd5e1;
    }
    .thumb:hover,
    .thumb:focus-visible {
        border-color: var(--game-accent-400);
        outline: none;
    }
    .thumb.active {
        border-color: #f59e0b;
        box-shadow: 0 0 0 1px color-mix(in srgb, #f59e0b 40%, transparent);
    }
    .thumb img {
        display: block;
        width: 100%;
        height: 2.35rem;
        object-fit: cover;
        border-radius: 0.2rem;
    }
    .cap {
        font-size: 0.6rem;
        line-height: 1.2;
        color: #94a3b8;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .thumb.act-0 .cap {
        color: var(--game-accent-300);
    }
    .thumb.act-1 .cap {
        color: #93c5fd;
    }
    .thumb.act-2 .cap {
        color: #fde68a;
    }
    .thumb.act-3 .cap {
        color: #fca5a5;
    }
    .compact .thumb {
        width: 3.6rem;
    }
    .compact .thumb img {
        height: 1.85rem;
    }
</style>
