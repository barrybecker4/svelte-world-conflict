<script lang="ts">
    import { onMount } from 'svelte';
    import { Button } from 'shared-ui';
    import type { CoopState } from '#lib/core/coop/types.js';
    import { contextualRecapTips } from '#lib/core/coop/score.js';
    import { audioSystem, SOUNDS } from '#lib/client/audio/index.js';
    import ToyBadge from '#lib/components/lab/ToyBadge.svelte';

    interface Props {
        coop: CoopState;
        onRematch?: () => void | Promise<void>;
    }

    let { coop, onRematch }: Props = $props();

    const migratedValue = $derived(
        coop.wallets.filter(wallet => wallet.migrated).reduce((sum, wallet) => sum + wallet.value, 0)
    );
    const totalValue = $derived(coop.wallets.reduce((sum, wallet) => sum + wallet.value, 0));
    const ratio = $derived(totalValue === 0 ? 0 : migratedValue / totalValue);
    const outcome = $derived(
        coop.phase === 'lost' ? 'Q-Day hit hard' : (coop.runScore?.label ?? 'Portfolio mostly safe')
    );
    const tips = $derived(coop.runScore ? contextualRecapTips(coop.runScore) : []);

    onMount(() => {
        const sound = coop.phase === 'won' ? SOUNDS.GAME_WON : SOUNDS.GAME_LOST;
        void audioSystem.playSound(sound).catch(() => {});
    });
</script>

<section class="recap" data-testid="end-recap" aria-live="polite">
    <div class="title-row">
        <h3>{outcome}</h3>
        <ToyBadge />
    </div>
    <p>
        Migrated value ratio: <strong data-testid="migrated-ratio">{(ratio * 100).toFixed(0)}%</strong>
        ({migratedValue}/{totalValue}). Target was 50%+ before quantum {coop.qDayThreshold}; full migration ends the run
        early.
    </p>
    {#if coop.runScore}
        <p data-testid="run-score">
            Score <strong>{coop.runScore.total}</strong>/100 — fit
            <span data-testid="run-score-fit">{coop.runScore.fit}</span>, speed
            <span data-testid="run-score-speed">{coop.runScore.speed}</span>, bytes
            <span data-testid="run-score-bytes">{coop.runScore.byteEff}</span>
        </p>
    {/if}
    <p class="prompt" data-testid="recap-toy-disclaimer">
        Fit scores and the graded total are TOY teaching aids, not migration advice for real wallets.
    </p>
    {#if tips.length > 0}
        <ul data-testid="recap-tips">
            {#each tips as tip}
                <li>{tip}</li>
            {/each}
        </ul>
    {/if}
    <ul>
        {#each coop.wallets as wallet (wallet.id)}
            <li>
                {wallet.label}: {wallet.migrated ? `→ ${wallet.scheme}` : `still ${wallet.scheme}`}
            </li>
        {/each}
    </ul>
    {#if onRematch}
        <div class="actions">
            <Button variant="primary" onclick={onRematch} data-testid="rematch-btn">Rematch</Button>
        </div>
    {/if}
</section>

<style>
    .recap {
        padding: 1.25rem;
        border-radius: 0.75rem;
        border: 1px solid color-mix(in srgb, var(--game-accent-500) 45%, transparent);
        background: color-mix(in srgb, var(--game-accent-900) 40%, transparent);
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
        max-width: 36rem;
    }
    .actions {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 0.75rem;
    }
    .title-row {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        flex-wrap: wrap;
    }
    h3 {
        margin: 0;
        color: var(--game-accent-200);
    }
    p {
        margin: 0;
        color: #cbd5e1;
        line-height: 1.45;
    }
    .prompt {
        color: #94a3b8;
        font-style: italic;
    }
    ul {
        margin: 0;
        padding-left: 1.1rem;
        color: #94a3b8;
        font-size: 0.9rem;
    }
</style>
