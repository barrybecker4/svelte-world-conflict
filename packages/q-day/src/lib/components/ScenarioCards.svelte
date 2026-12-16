<script lang="ts">
    import { schemeDisplayName, type SchemeId } from '#lib/core/index.js';
    import { WALLET_SCENARIOS } from '#lib/campaign/scenarios.js';
    import ExplainTip from './lab/ExplainTip.svelte';
    import ToyBadge from './lab/ToyBadge.svelte';

    interface Props {
        ontaskcomplete?: (correctCount: number) => void;
    }

    let { ontaskcomplete }: Props = $props();

    const schemeOptions: Array<{ id: SchemeId; label: string }> = [
        { id: 'schnorr', label: 'Schnorr (today’s baseline)' },
        { id: 'slh-dsa', label: `${schemeDisplayName('slh-dsa')} — stateless hash` },
        { id: 'shrincs', label: 'SHRINCS (stateful hash + fallback)' },
        { id: 'ml-dsa', label: `${schemeDisplayName('ml-dsa')} — lattice standard` },
        { id: 'falcon', label: `${schemeDisplayName('falcon')} — compact lattice` }
    ];

    let picks = $state<Record<string, SchemeId | ''>>(
        Object.fromEntries(WALLET_SCENARIOS.map(scenario => [scenario.id, '']))
    );
    let submitted = $state(false);
    let correctCount = $state(0);

    const allPicked = $derived(WALLET_SCENARIOS.every(scenario => picks[scenario.id] !== ''));

    function submit() {
        let count = 0;
        for (const scenario of WALLET_SCENARIOS) {
            if (picks[scenario.id] === scenario.correctSchemeId) count += 1;
        }
        correctCount = count;
        submitted = true;
        ontaskcomplete?.(count);
    }

    function retry() {
        submitted = false;
    }
</script>

<div class="scenarios" data-testid="scenario-cards">
    <header class="head">
        <ToyBadge />
        <h3>Wallet scenarios</h3>
        <ExplainTip
            text="Match each wallet need to a scheme. Use size bars as a hint — there is no single winner."
            testid="scenario-cards-tip"
        />
    </header>

    <ul class="list">
        {#each WALLET_SCENARIOS as scenario}
            <li
                data-testid={`scenario-${scenario.id}`}
                class:matched={submitted && picks[scenario.id] === scenario.correctSchemeId}
                class:mismatched={submitted && picks[scenario.id] !== scenario.correctSchemeId}
            >
                <h4>{scenario.title}</h4>
                <p>{scenario.prompt}</p>
                <label>
                    Scheme
                    <select
                        data-testid={`scenario-pick-${scenario.id}`}
                        bind:value={picks[scenario.id]}
                        disabled={submitted}
                    >
                        <option value="">Choose…</option>
                        {#each schemeOptions as opt}
                            <option value={opt.id}>{opt.label}</option>
                        {/each}
                    </select>
                </label>
                {#if submitted}
                    <p class="result" class:ok={picks[scenario.id] === scenario.correctSchemeId}>
                        {picks[scenario.id] === scenario.correctSchemeId ? 'Good fit' : 'Different fit'}
                        — {scenario.rationale}
                    </p>
                {/if}
            </li>
        {/each}
    </ul>

    <div class="actions">
        <button type="button" data-testid="scenario-submit" onclick={submit} disabled={submitted || !allPicked}>
            Check matches
        </button>
        {#if submitted}
            <button type="button" class="ghost" data-testid="scenario-retry" onclick={retry}>Edit choices</button>
        {/if}
    </div>
    {#if submitted}
        <p class="status" data-testid="scenario-status">{correctCount}/{WALLET_SCENARIOS.length} matched</p>
    {/if}
</div>

<style>
    .scenarios {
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
    .list {
        list-style: none;
        margin: 0;
        padding: 0;
        display: flex;
        flex-direction: column;
        gap: 0.65rem;
    }
    li {
        padding: 0.75rem;
        border-radius: 0.45rem;
        border: 1px solid #334155;
        background: #0f172a;
    }
    li.matched {
        border-color: color-mix(in srgb, #14b8a6 60%, #334155);
    }
    li.mismatched {
        border-color: color-mix(in srgb, #f59e0b 60%, #334155);
    }
    h4 {
        margin: 0 0 0.35rem;
        color: var(--game-accent-300);
    }
    p {
        margin: 0 0 0.5rem;
        color: #cbd5e1;
        font-size: 0.9rem;
    }
    label {
        display: flex;
        flex-direction: column;
        gap: 0.25rem;
        font-size: 0.8rem;
        color: #94a3b8;
    }
    select {
        min-height: 44px;
        border-radius: 0.35rem;
        border: 1px solid #475569;
        background: #111827;
        color: #e2e8f0;
        padding: 0.35rem 0.5rem;
    }
    select:focus-visible {
        outline: 2px solid var(--game-accent-400);
        outline-offset: 2px;
    }
    .result {
        margin-top: 0.5rem;
        font-size: 0.85rem;
        color: #fde68a;
    }
    .result.ok {
        color: #5eead4;
    }
    .actions {
        display: flex;
        gap: 0.5rem;
        flex-wrap: wrap;
    }
    button {
        min-height: 44px;
        width: fit-content;
        padding: 0.4rem 0.85rem;
        border-radius: 0.35rem;
        border: 1px solid var(--game-accent-500);
        background: var(--game-accent-800);
        color: #ecfeff;
        font-weight: 600;
        cursor: pointer;
    }
    button.ghost {
        border-color: #475569;
        background: #0f172a;
        color: #cbd5e1;
    }
    button:disabled {
        opacity: 0.5;
        cursor: not-allowed;
    }
    button:focus-visible {
        outline: 2px solid var(--game-accent-400);
        outline-offset: 2px;
    }
    .status {
        margin: 0;
        color: #94a3b8;
        font-size: 0.85rem;
    }
</style>
