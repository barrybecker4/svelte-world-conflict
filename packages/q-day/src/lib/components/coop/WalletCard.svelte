<script lang="ts">
    import ExplainTip from '#lib/components/lab/ExplainTip.svelte';
    import { walletTip } from '#lib/coop/coopTooltipCopy.js';
    import type { Wallet } from '#lib/core/coop/types.js';

    interface Props {
        wallet: Wallet;
        selected: boolean;
        onSelect: () => void;
    }

    let { wallet, selected, onSelect }: Props = $props();

    const tip = $derived(walletTip(wallet.archetype, wallet.value, wallet.migrated));
</script>

<div class="wallet-row">
    <button
        type="button"
        class="wallet"
        class:selected
        class:migrated={wallet.migrated}
        data-testid={`wallet-${wallet.id}`}
        aria-pressed={selected}
        onclick={onSelect}
    >
        <div class="top">
            <strong>{wallet.label}</strong>
            <span class="value">{wallet.value}</span>
        </div>
        <div class="meta">
            <span>{wallet.archetype}</span>
            <span>{wallet.migrated ? wallet.scheme : (wallet.chosenScheme ?? wallet.scheme)}</span>
            {#if wallet.migrated}
                <span class="badge">Migrated</span>
            {/if}
        </div>
    </button>
    <ExplainTip text={tip} testid={`tip-wallet-${wallet.id}`} />
</div>

<style>
    .wallet-row {
        display: flex;
        align-items: flex-start;
        gap: 0.25rem;
    }
    .wallet {
        text-align: left;
        flex: 1;
        min-height: 44px;
        padding: 0.65rem 0.75rem;
        border-radius: 0.5rem;
        border: 1px solid #334155;
        background: #0f172a;
        color: #e2e8f0;
        cursor: pointer;
        touch-action: manipulation;
    }
    .wallet.selected {
        border-color: var(--game-accent-400);
        box-shadow: 0 0 0 1px var(--game-accent-500);
    }
    .wallet.migrated {
        opacity: 0.85;
        border-color: #0d9488;
    }
    .wallet:focus-visible {
        outline: 2px solid var(--game-accent-400);
        outline-offset: 2px;
    }
    .top {
        display: flex;
        justify-content: space-between;
        gap: 0.5rem;
    }
    .value {
        font-variant-numeric: tabular-nums;
        color: var(--game-accent-200);
    }
    .meta {
        display: flex;
        flex-wrap: wrap;
        gap: 0.4rem;
        margin-top: 0.35rem;
        font-size: 0.75rem;
        color: #94a3b8;
    }
    .badge {
        color: #5eead4;
        font-weight: 700;
    }
</style>
