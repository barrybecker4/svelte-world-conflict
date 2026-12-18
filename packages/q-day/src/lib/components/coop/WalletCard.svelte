<script lang="ts">
    import { EXPOSURE_BADGE_TIP, walletTip } from '#lib/coop/coopTooltipCopy.js';
    import { exposureLoss } from '#lib/core/coop/epoch.js';
    import type { Archetype, Wallet } from '#lib/core/coop/types.js';
    import { schemeDisplayName } from '#lib/core/displayNames.js';

    interface Props {
        wallet: Wallet;
        selected: boolean;
        quantumLevel?: number;
        lossFraction: number;
        disabled?: boolean;
        highlighted?: boolean;
        claimerName?: string | null;
        onSelect: () => void;
    }

    let {
        wallet,
        selected,
        quantumLevel = 0,
        lossFraction,
        disabled = false,
        highlighted = false,
        claimerName = null,
        onSelect
    }: Props = $props();

    const ARCHETYPE_NEEDS: Record<Archetype, string> = {
        'cold-vault': 'Offline long-term · favors conservative hashes',
        'hardware-wallet': 'Device-held · compact stateful keys',
        'exchange-hot': 'High throughput · stateless & fast',
        lightning: 'Frequent payments · tiny signatures',
        'multisig-treasury': 'Shared custody · balanced & stateless'
    };

    const plannedScheme = $derived(
        !wallet.migrated && wallet.chosenScheme && wallet.chosenScheme !== 'schnorr' ? wallet.chosenScheme : null
    );
    const tip = $derived(walletTip(wallet.archetype, wallet.value, wallet.migrated, Boolean(plannedScheme)));
    const nextLoss = $derived(exposureLoss(wallet, quantumLevel + 1, lossFraction));
    const exposureUrgency = $derived.by<'safe' | 'draining' | 'imminent' | 'watch'>(() => {
        if (wallet.migrated || wallet.shielded || !wallet.value) return 'safe';
        if (quantumLevel >= wallet.exposure) return 'draining';
        if (quantumLevel >= wallet.exposure - 1) return 'imminent';
        return 'watch';
    });
    const exposureTitle = $derived(`${EXPOSURE_BADGE_TIP} Toy threshold for this wallet: Q≥${wallet.exposure}.`);
</script>

<button
    type="button"
    class="wallet"
    class:selected
    class:migrated={wallet.migrated}
    class:draining={exposureUrgency === 'draining'}
    class:imminent={exposureUrgency === 'imminent'}
    class:highlighted
    data-testid={`wallet-${wallet.id}`}
    aria-pressed={selected}
    title={tip}
    {disabled}
    onclick={onSelect}
>
    <div class="top">
        <strong>{wallet.label}</strong>
        <span class="value-group">
            <span class="value">{wallet.value}</span>
            {#if wallet.valueLostToExposure > 0}
                <span class="lost" title="Value lost to quantum exposure">−{wallet.valueLostToExposure}</span>
            {/if}
        </span>
    </div>

    <p class="need">{ARCHETYPE_NEEDS[wallet.archetype]}</p>

    <div class="meta">
        {#if wallet.migrated}
            <span class="pill pill-safe">✓ {schemeDisplayName(wallet.scheme)}</span>
        {:else if exposureUrgency === 'draining'}
            <span class="pill pill-draining" data-testid={`wallet-exposure-${wallet.id}`} title={exposureTitle}>
                Draining · −{nextLoss} next tick
            </span>
        {:else if exposureUrgency === 'imminent'}
            <span class="pill pill-imminent" data-testid={`wallet-exposure-${wallet.id}`} title={exposureTitle}>
                At risk · −{nextLoss} at Q={wallet.exposure}
            </span>
        {:else if exposureUrgency === 'watch'}
            <span class="pill pill-watch" data-testid={`wallet-exposure-${wallet.id}`} title={exposureTitle}>
                Exposed at Q≥{wallet.exposure}
            </span>
        {/if}

        {#if plannedScheme}
            <span class="pill pill-planned" data-testid={`wallet-planned-${wallet.id}`}>
                Planned: {schemeDisplayName(plannedScheme)}{#if wallet.stagedBy}
                    {' '}· {wallet.stagedBy}{/if} — not yet migrated
            </span>
        {:else if !wallet.migrated}
            <span class="pill pill-schnorr">On Schnorr</span>
        {/if}

        {#if !wallet.migrated && claimerName}
            <span class="pill pill-claim" data-testid={`wallet-claim-${wallet.id}`}>Claimed · {claimerName}</span>
        {/if}
        {#if !wallet.migrated && wallet.shielded}
            <span class="pill pill-shield" data-testid={`wallet-shield-${wallet.id}`}>Shielded</span>
        {/if}
    </div>
</button>

<style>
    .wallet {
        text-align: left;
        width: 100%;
        min-height: 44px;
        padding: 0.7rem 0.85rem;
        border-radius: 0.55rem;
        border: 1px solid #334155;
        background: #0f172a;
        color: #e2e8f0;
        cursor: pointer;
        touch-action: manipulation;
        display: flex;
        flex-direction: column;
        gap: 0.35rem;
        transition:
            border-color 0.15s ease,
            background-color 0.15s ease;
    }
    .wallet:hover:not(:disabled) {
        border-color: #475569;
        background: #131f37;
    }
    .wallet:disabled {
        cursor: default;
    }
    .wallet.selected {
        border-color: var(--game-accent-400);
        background: color-mix(in srgb, var(--game-accent-900) 40%, #0f172a);
        box-shadow: 0 0 0 1px var(--game-accent-500);
    }
    .wallet.highlighted {
        border-color: var(--game-accent-300);
        box-shadow: 0 0 0 2px color-mix(in srgb, var(--game-accent-400) 70%, transparent);
    }
    .wallet.migrated {
        opacity: 0.88;
        border-color: color-mix(in srgb, #14b8a6 55%, #334155);
    }
    .wallet:not(.migrated):has(.pill-planned) {
        border-style: dashed;
    }
    .wallet.draining:not(.selected) {
        border-color: color-mix(in srgb, #ef4444 75%, #334155);
        background: color-mix(in srgb, #7f1d1d 22%, #0f172a);
    }
    .wallet.imminent:not(.selected) {
        border-color: color-mix(in srgb, #f59e0b 65%, #334155);
    }
    .wallet:focus-visible {
        outline: 2px solid var(--game-accent-400);
        outline-offset: 2px;
    }
    .top {
        display: flex;
        justify-content: space-between;
        align-items: baseline;
        gap: 0.5rem;
    }
    .top strong {
        font-size: 0.94rem;
        color: #f8fafc;
    }
    .value-group {
        display: inline-flex;
        align-items: baseline;
        gap: 0.3rem;
        font-variant-numeric: tabular-nums;
    }
    .value {
        font-weight: 700;
        color: var(--game-accent-200);
    }
    .lost {
        font-size: 0.75rem;
        font-weight: 700;
        color: #f87171;
    }
    .need {
        margin: 0;
        font-size: 0.76rem;
        color: #94a3b8;
        line-height: 1.3;
    }
    .meta {
        display: flex;
        flex-wrap: wrap;
        gap: 0.35rem;
        margin-top: 0.1rem;
    }
    .pill {
        display: inline-flex;
        align-items: center;
        padding: 0.14rem 0.45rem;
        border-radius: 999px;
        font-size: 0.7rem;
        font-weight: 600;
        letter-spacing: 0.01em;
    }
    .pill-safe {
        background: color-mix(in srgb, #14b8a6 20%, #0f172a);
        color: #5eead4;
        border: 1px solid color-mix(in srgb, #14b8a6 50%, transparent);
    }
    .pill-draining {
        background: color-mix(in srgb, #ef4444 25%, #0f172a);
        color: #fecaca;
        border: 1px solid color-mix(in srgb, #ef4444 70%, transparent);
    }
    .pill-imminent {
        background: color-mix(in srgb, #f59e0b 20%, #0f172a);
        color: #fde68a;
        border: 1px solid color-mix(in srgb, #f59e0b 55%, transparent);
    }
    .pill-watch {
        background: #1e293b;
        color: #94a3b8;
        border: 1px solid #334155;
    }
    .pill-planned {
        background: color-mix(in srgb, #38bdf8 18%, #0f172a);
        color: #bae6fd;
        border: 1px solid color-mix(in srgb, #38bdf8 45%, transparent);
    }
    .pill-schnorr {
        background: transparent;
        color: #64748b;
        border: 1px solid #334155;
    }
    .pill-claim {
        background: color-mix(in srgb, #a78bfa 18%, #0f172a);
        color: #ddd6fe;
        border: 1px solid color-mix(in srgb, #a78bfa 45%, transparent);
    }
    .pill-shield {
        background: color-mix(in srgb, #34d399 18%, #0f172a);
        color: #a7f3d0;
        border: 1px solid color-mix(in srgb, #34d399 50%, transparent);
    }
</style>
