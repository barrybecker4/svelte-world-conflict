<script lang="ts">
    import { onMount } from 'svelte';
    import { Button } from 'shared-ui';
    import type { CoopState } from '#lib/core/coop/types.js';
    import { buildRunReview } from '#lib/core/coop/review.js';
    import { portfolio } from '#lib/core/coop/score.js';
    import { BITCOIN_QUIZZES } from '#lib/campaign/quizzes.js';
    import QuizMoment from '../QuizMoment.svelte';
    import { getDifficultyPreset } from '#lib/core/coop/difficulty.js';
    import { archetypeDisplayName, schemeDisplayName } from '#lib/core/displayNames.js';
    import { audioSystem, SOUNDS } from '#lib/client/audio/index.js';
    import ToyBadge from '#lib/components/lab/ToyBadge.svelte';

    interface Props {
        coop: CoopState;
        onRematch?: () => void | Promise<void>;
    }

    let { coop, onRematch }: Props = $props();

    const review = $derived(coop.runReview ?? buildRunReview(coop));
    const progress = $derived(portfolio(coop));
    const question = $derived(BITCOIN_QUIZZES[(coop.seed >>> 0) % BITCOIN_QUIZZES.length]!);
    const outcome = $derived(
        coop.phase === 'lost' ? 'Q-Day hit hard' : (coop.runScore?.label ?? 'Portfolio mostly safe')
    );
    const difficultyLabel = $derived(getDifficultyPreset(review.difficulty).label);
    const lessons = $derived(review.lessons);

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
        Difficulty <strong data-testid="recap-difficulty">{difficultyLabel}</strong>. Migrated value ratio:
        <strong data-testid="migrated-ratio"
            >{progress.total ? Math.floor((100 * progress.saved) / progress.total) : 0}%</strong
        >
        ({progress.saved}/{progress.total}). Target: {progress.target} (at least half the starting value).
        {#if progress.lost > 0}Exposure cost {progress.lost} value before the run ended.{/if}
    </p>
    {#if coop.runScore}
        <p data-testid="run-score">
            Score <strong>{coop.runScore.total}</strong>/100 — fit
            <span data-testid="run-score-fit">{coop.runScore.fit}</span>, speed
            <span data-testid="run-score-speed">{coop.runScore.speed}</span>, bytes
            <span data-testid="run-score-bytes">{coop.runScore.byteEff}</span
            >{#if (coop.runScore.exposurePenalty ?? 0) > 0}, exposure
                <span data-testid="run-score-exposure">−{coop.runScore.exposurePenalty}</span>{/if}
        </p>
    {:else}
        <p data-testid="run-score-missing">No graded score on a loss — review the credit ledger below.</p>
    {/if}

    <div class="credit" data-testid="recap-credit">
        <h4>Where you kept or lost credit</h4>
        <ul>
            {#each review.credit as line (line.kind + line.label)}
                <li data-testid={`credit-${line.kind}`}>
                    <div class="credit-head">
                        <strong>{line.label}</strong>
                        <span class="credit-nums">
                            {#if line.earned > 0}<span class="earned">+{line.earned}</span>{/if}
                            {#if line.lost > 0}<span class="lost"
                                    >{line.kind === 'unmigrated' ? `${line.lost} value` : `−${line.lost}`}</span
                                >{/if}
                            {#if line.earned === 0 && line.lost === 0}<span class="neutral">—</span>{/if}
                        </span>
                    </div>
                    <p>{line.detail}</p>
                </li>
            {/each}
        </ul>
    </div>

    <div class="wallets" data-testid="recap-wallets">
        <h4>Per-wallet review</h4>
        <div class="table-wrap">
            <table>
                <thead>
                    <tr>
                        <th>Wallet</th>
                        <th>Used</th>
                        <th>Better</th>
                        <th>Fit</th>
                        <th>Bytes</th>
                        <th>Epoch</th>
                        <th>Verdict</th>
                    </tr>
                </thead>
                <tbody>
                    {#each review.wallets as wallet (wallet.walletId)}
                        <tr data-testid={`recap-wallet-${wallet.walletId}`}>
                            <td>
                                <strong>{wallet.label}</strong>
                                <span class="arch">{archetypeDisplayName(wallet.archetype)}</span>
                            </td>
                            <td>{schemeDisplayName(wallet.schemeUsed)}</td>
                            <td>{schemeDisplayName(wallet.betterScheme)}</td>
                            <td>
                                {wallet.fit}/{wallet.bestFit}
                                {#if wallet.fitGap > 0}
                                    <span class="gap">−{wallet.fitGap}</span>
                                {/if}
                            </td>
                            <td>
                                {wallet.migrated ? wallet.bytesSpent : '—'}
                                {#if wallet.migrated && wallet.bytesSpent > wallet.optimalBytes}
                                    <span class="gap">vs {wallet.optimalBytes}</span>
                                {/if}
                            </td>
                            <td>{wallet.migratedAtEpoch ?? '—'}</td>
                            <td>{wallet.verdict}</td>
                        </tr>
                    {/each}
                </tbody>
            </table>
        </div>
    </div>

    {#if lessons.length > 0}
        <div class="lessons" data-testid="recap-lessons">
            <h4>What to try next</h4>
            <ul data-testid="recap-tips">
                {#each lessons as tip}
                    <li>{tip}</li>
                {/each}
            </ul>
        </div>
    {/if}

    <p class="prompt" data-testid="recap-toy-disclaimer">
        Fit scores and the graded total are TOY teaching aids, not migration advice for real wallets.
    </p>

    {#if onRematch}
        <div class="actions">
            <Button variant="primary" onclick={onRematch} data-testid="rematch-btn">Rematch</Button>
        </div>
    {/if}
    {#key question}
        <QuizMoment {question} />
    {/key}
</section>

<style>
    .recap {
        padding: 1.25rem;
        border-radius: 0.75rem;
        border: 1px solid color-mix(in srgb, var(--game-accent-500) 45%, transparent);
        background: color-mix(in srgb, var(--game-accent-900) 40%, transparent);
        display: flex;
        flex-direction: column;
        gap: 0.85rem;
        max-width: min(56rem, 100%);
        width: 100%;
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
    h3,
    h4 {
        margin: 0;
        color: var(--game-accent-200);
    }
    h4 {
        font-size: 0.95rem;
        margin-bottom: 0.4rem;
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
    .credit ul,
    .lessons ul {
        margin: 0;
        padding-left: 0;
        list-style: none;
        display: flex;
        flex-direction: column;
        gap: 0.55rem;
    }
    .credit li,
    .lessons li {
        padding: 0.55rem 0.65rem;
        border-radius: 0.45rem;
        border: 1px solid #334155;
        background: color-mix(in srgb, #0f172a 75%, transparent);
        color: #94a3b8;
        font-size: 0.88rem;
    }
    .credit-head {
        display: flex;
        justify-content: space-between;
        gap: 0.5rem;
        align-items: baseline;
        color: #e2e8f0;
        margin-bottom: 0.25rem;
    }
    .credit-nums {
        font-variant-numeric: tabular-nums;
        font-size: 0.85rem;
        display: inline-flex;
        gap: 0.45rem;
    }
    .earned {
        color: #5eead4;
        font-weight: 700;
    }
    .lost {
        color: #fca5a5;
        font-weight: 700;
    }
    .neutral {
        color: #64748b;
    }
    .table-wrap {
        overflow-x: auto;
    }
    table {
        width: 100%;
        border-collapse: collapse;
        font-size: 0.8rem;
        color: #cbd5e1;
    }
    th,
    td {
        text-align: left;
        padding: 0.45rem 0.4rem;
        border-bottom: 1px solid #334155;
        vertical-align: top;
    }
    th {
        color: #94a3b8;
        font-weight: 600;
        white-space: nowrap;
    }
    .arch {
        display: block;
        color: #64748b;
        font-size: 0.72rem;
    }
    .gap {
        color: #fca5a5;
        font-size: 0.72rem;
        margin-left: 0.2rem;
    }
</style>
