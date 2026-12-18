<script lang="ts">
    import { Button } from 'shared-ui';
    import ToyBadge from '#lib/components/lab/ToyBadge.svelte';
    import type { CoopState } from '#lib/core/coop/types.js';
    import { WARNING_ACTS, getWarningSign, warningsSeen } from '#lib/core/coop/warnings.js';
    import { dismissWarning, openWarning, warningUi } from '#lib/coop/warningUi.svelte.js';

    interface Props {
        coop: CoopState;
    }

    let { coop }: Props = $props();

    const seenIds = $derived(warningsSeen(coop));
    const latestWarning = $derived.by(() => {
        for (let i = coop.log.length - 1; i >= 0; i--) {
            const entry = coop.log[i]!;
            if (entry.kind === 'warning' && entry.warningId) {
                return { epoch: entry.epoch, id: entry.warningId };
            }
        }
        return null;
    });

    $effect(() => {
        if (coop.epoch === 0 && coop.sequence === 0) {
            warningUi.dismissedAutoEpoch = -1;
            warningUi.focusedId = null;
        }
    });

    $effect(() => {
        const latest = latestWarning;
        if (!latest) return;
        if (latest.epoch <= warningUi.dismissedAutoEpoch) return;
        openWarning(latest.id);
    });

    const focused = $derived.by(() => {
        const id = warningUi.focusedId;
        if (!id || !seenIds.includes(id)) return null;
        return getWarningSign(id);
    });
</script>

{#if focused}
    {@const act = WARNING_ACTS[focused.act]}
    <article class="cinema" data-testid="warning-cinema" aria-live="polite">
        <div class="still-wrap">
            <img class="still" src={focused.imagePath} alt="" width="640" height="360" loading="lazy" />
        </div>
        <div class="copy">
            <div class="copy-top">
                <span class="act">{act.label}</span>
                <ToyBadge />
                <span class="illus">Illustrative scenario</span>
            </div>
            <h3 class="headline">{focused.headline}</h3>
            <p class="body">{focused.body}</p>
            <p class="watch"><strong>What to watch for:</strong> {focused.watchFor}</p>
            <div class="actions">
                <Button
                    variant="secondary"
                    size="sm"
                    data-testid="warning-dismiss"
                    onclick={() => dismissWarning(coop.epoch)}
                >
                    Dismiss
                </Button>
            </div>
        </div>
    </article>
{/if}

<style>
    .cinema {
        display: grid;
        grid-template-columns: minmax(12rem, 42%) 1fr;
        gap: 1rem;
        align-items: stretch;
        padding: 0.85rem;
        border-radius: 0.65rem;
        border: 1px solid color-mix(in srgb, var(--game-accent-500) 45%, #334155);
        background:
            linear-gradient(
                135deg,
                color-mix(in srgb, #0f172a 92%, var(--game-accent-900)),
                color-mix(in srgb, #1e293b 88%, #78350f)
            );
        box-shadow: 0 0 0 1px color-mix(in srgb, #f59e0b 18%, transparent);
        margin-bottom: 0.85rem;
    }
    .still-wrap {
        border-radius: 0.45rem;
        overflow: hidden;
        border: 1px solid #334155;
        background: #020617;
        min-height: 8rem;
    }
    .still {
        display: block;
        width: 100%;
        height: 100%;
        object-fit: cover;
    }
    .copy {
        display: flex;
        flex-direction: column;
        gap: 0.45rem;
        min-width: 0;
    }
    .copy-top {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.45rem;
    }
    .act {
        font-size: 0.7rem;
        text-transform: uppercase;
        letter-spacing: 0.06em;
        color: var(--game-accent-300);
        font-weight: 700;
    }
    .illus {
        font-size: 0.7rem;
        color: #fde68a;
        border: 1px solid color-mix(in srgb, #f59e0b 50%, transparent);
        border-radius: 999px;
        padding: 0.1rem 0.45rem;
    }
    .headline {
        margin: 0;
        font-size: 1.05rem;
        color: #f8fafc;
        line-height: 1.25;
    }
    .body {
        margin: 0;
        font-size: 0.85rem;
        line-height: 1.45;
        color: #cbd5e1;
    }
    .watch {
        margin: 0;
        font-size: 0.8rem;
        line-height: 1.4;
        color: #fde68a;
    }
    .actions {
        display: flex;
        flex-wrap: wrap;
        gap: 0.55rem;
        align-items: center;
        margin-top: 0.25rem;
    }
    @media (max-width: 720px) {
        .cinema {
            grid-template-columns: 1fr;
        }
        .still-wrap {
            max-height: 11rem;
        }
    }
</style>
