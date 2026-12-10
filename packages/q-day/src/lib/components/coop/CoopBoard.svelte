<script lang="ts">
    import { Button } from 'shared-ui';
    import ToyBadge from '#lib/components/lab/ToyBadge.svelte';
    import ExplainTip from '#lib/components/lab/ExplainTip.svelte';
    import { effectiveMigrationCostBytes } from '#lib/core/coop/fit.js';
    import type { CoopAction, CoopState } from '#lib/core/coop/types.js';
    import { COOP_SCHEMES } from '#lib/core/coop/types.js';
    import type { SchemeId } from '#lib/core/types.js';
    import { audioSystem, SOUNDS } from '#lib/client/audio/index.js';
    import {
        ACTION_TIPS,
        EVENT_LOG_TIP,
        FIT_PART_TIPS,
        SCHEME_HEALTH_TIP,
        SCHEME_TIPS
    } from '#lib/coop/coopTooltipCopy.js';
    import WalletCard from './WalletCard.svelte';
    import RolePanel from './RolePanel.svelte';
    import EventLog from './EventLog.svelte';
    import EndRecap from './EndRecap.svelte';

    function playUi(sound: (typeof SOUNDS)[keyof typeof SOUNDS]) {
        void audioSystem.playSound(sound).catch(() => {});
    }

    interface Props {
        coop: CoopState;
        mySlotIndex: number | null;
        /** Offline practice: parent applies reduce locally. Online: parent posts to API. */
        onAction: (action: CoopAction) => void | Promise<void>;
        onRematch?: () => void | Promise<void>;
        planningSeconds?: number;
        busy?: boolean;
        /** Bindable countdown for the left info panel. */
        timerLeft?: number;
    }

    let {
        coop,
        mySlotIndex,
        onAction,
        onRematch,
        planningSeconds = 0,
        busy = false,
        timerLeft = $bindable(0)
    }: Props = $props();

    let selectedWalletId = $state<string | null>(null);
    let timerId: ReturnType<typeof setInterval> | null = null;

    const mySeat = $derived(
        mySlotIndex === null ? null : (coop.seats.find(seat => seat.slotIndex === mySlotIndex) ?? null)
    );
    const isEnded = $derived(coop.phase === 'won' || coop.phase === 'lost');
    const selectedWallet = $derived(coop.wallets.find(wallet => wallet.id === selectedWalletId) ?? null);
    const activeScheme = $derived(
        selectedWallet ? (selectedWallet.migrated ? selectedWallet.scheme : selectedWallet.chosenScheme) : null
    );
    const migrationsLeft = $derived(
        coop.migrationsPerEpoch === null ? null : Math.max(0, coop.migrationsPerEpoch - coop.migrationsThisEpoch)
    );

    function schemeCost(scheme: SchemeId): number {
        return effectiveMigrationCostBytes(scheme, coop.schemeHealth[scheme] ?? 100, coop.healthCostThreshold);
    }

    const migrateBlockedReason = $derived.by<string | null>(() => {
        if (!selectedWallet) return 'Select a wallet first.';
        if (selectedWallet.migrated) return `${selectedWallet.label} is already migrated.`;
        if (migrationsLeft !== null && migrationsLeft <= 0) return 'No migrations left this epoch.';
        const scheme = selectedWallet.chosenScheme;
        if (!scheme || scheme === 'schnorr') return 'Pick a post-quantum scheme first.';
        const cost = schemeCost(scheme);
        if (cost > coop.blockBytesRemaining) {
            return `${scheme} needs ${cost} block bytes (${coop.blockBytesRemaining} left this epoch).`;
        }
        return null;
    });

    const researchTarget = $derived.by<SchemeId | null>(() => {
        if (activeScheme && activeScheme !== 'schnorr' && (coop.schemeHealth[activeScheme] ?? 100) < 100) {
            return activeScheme;
        }
        let lowest: SchemeId | null = null;
        let lowestHealth = 100;
        for (const scheme of COOP_SCHEMES) {
            if (scheme === 'schnorr') continue;
            const health = coop.schemeHealth[scheme] ?? 100;
            if (health < lowestHealth) {
                lowestHealth = health;
                lowest = scheme;
            }
        }
        return lowest;
    });

    $effect(() => {
        if (timerId) {
            clearInterval(timerId);
            timerId = null;
        }
        if (isEnded || planningSeconds <= 0 || coop.phase !== 'planning') {
            timerLeft = 0;
            return;
        }
        timerLeft = planningSeconds;
        timerId = setInterval(() => {
            timerLeft = Math.max(0, timerLeft - 1);
            if (timerLeft === 0 && mySeat && !mySeat.ready && !mySeat.isAI) {
                void onAction({ type: 'markReady', seatIndex: mySeat.slotIndex });
            }
        }, 1000);
        return () => {
            if (timerId) clearInterval(timerId);
        };
    });

    function pickWallet(walletId: string) {
        selectedWalletId = walletId;
    }

    async function chooseScheme(scheme: SchemeId) {
        if (mySlotIndex === null || !selectedWalletId || busy || isEnded) return;
        await onAction({
            type: 'chooseScheme',
            walletId: selectedWalletId,
            scheme,
            seatIndex: mySlotIndex
        });
    }

    async function migrateSelected() {
        if (mySlotIndex === null || !selectedWalletId || busy || isEnded || migrateBlockedReason !== null) return;
        playUi(SOUNDS.MIGRATE);
        await onAction({
            type: 'migrate',
            walletId: selectedWalletId,
            seatIndex: mySlotIndex
        });
    }

    async function research(scheme: SchemeId | null) {
        if (mySlotIndex === null || !scheme || busy || isEnded) return;
        await onAction({ type: 'research', scheme, seatIndex: mySlotIndex });
    }

    async function markReady() {
        if (mySlotIndex === null || busy || isEnded || mySeat?.ready) return;
        playUi(SOUNDS.READY);
        await onAction({ type: 'markReady', seatIndex: mySlotIndex });
    }

    const roleLabel: Record<string, string> = {
        'hardware-lead': 'Hardware Lead',
        'node-operator': 'Node Operator',
        'security-researcher': 'Security Researcher',
        'wallet-owner': 'Wallet Owner'
    };
</script>

<section class="coop-board" data-testid="game-interface" aria-label="Migrate Before Q-Day">
    <header class="header">
        <div class="title-row">
            <h2>Board</h2>
            <ToyBadge />
            <ExplainTip
                text="TOY co-op: migrate wallets to PQ schemes before quantum level hits the Q-Day threshold. Fit scores teach size/state tradeoffs — not real crypto advice."
                testid="tip-board"
            />
        </div>
    </header>

    {#if isEnded}
        <EndRecap {coop} {onRematch} />
    {:else}
        <div class="layout">
            <div class="wallets" data-testid="wallet-list">
                <h3>
                    Wallets
                    <ExplainTip
                        text="Select a wallet, choose a scheme that fits its archetype, then Migrate. Value counts toward the Migrated meter."
                        testid="tip-wallets"
                    />
                </h3>
                {#each coop.wallets as wallet (wallet.id)}
                    <WalletCard
                        {wallet}
                        selected={selectedWalletId === wallet.id}
                        onSelect={() => pickWallet(wallet.id)}
                    />
                {/each}
            </div>

            <div class="controls">
                <RolePanel seats={coop.seats} {mySlotIndex} {roleLabel} />

                <div class="scheme-picker" data-testid="scheme-picker">
                    <h3>
                        Choose scheme {selectedWallet ? `for ${selectedWallet.label}` : ''}
                        <ExplainTip
                            text="Pick a post-quantum scheme for the selected wallet. Numbers show scheme health and block-byte cost."
                            testid="tip-scheme-picker"
                        />
                    </h3>
                    <div class="scheme-row">
                        {#each COOP_SCHEMES as scheme (scheme)}
                            <div class="scheme-wrap">
                                <button
                                    type="button"
                                    class="scheme-btn"
                                    class:active={activeScheme === scheme}
                                    aria-pressed={activeScheme === scheme}
                                    data-testid={`scheme-${scheme}`}
                                    disabled={busy || !selectedWallet || selectedWallet.migrated}
                                    onclick={() => chooseScheme(scheme)}
                                >
                                    <span>{scheme}</span>
                                    <span class="health">
                                        {coop.schemeHealth[scheme]} · {schemeCost(scheme)} B
                                    </span>
                                </button>
                                <ExplainTip
                                    text={`${SCHEME_TIPS[scheme]} ${SCHEME_HEALTH_TIP}`}
                                    testid={`tip-scheme-${scheme}`}
                                />
                            </div>
                        {/each}
                    </div>
                    <div class="action-row">
                        <div class="action-wrap">
                            <Button
                                variant="primary"
                                disabled={busy || migrateBlockedReason !== null}
                                onclick={migrateSelected}
                                data-testid="migrate-btn"
                            >
                                Migrate
                            </Button>
                            <ExplainTip text={ACTION_TIPS.migrate} testid="tip-migrate" />
                        </div>
                        <div class="action-wrap">
                            <Button
                                variant="secondary"
                                disabled={busy || coop.researchPool <= 0 || researchTarget === null}
                                onclick={() => research(researchTarget)}
                                data-testid="research-btn"
                            >
                                {#if researchTarget}
                                    Research {researchTarget} (+health) · pool {coop.researchPool}
                                {:else}
                                    Research (all 100) · pool {coop.researchPool}
                                {/if}
                            </Button>
                            <ExplainTip text={ACTION_TIPS.research} testid="tip-research" />
                        </div>
                        <div class="action-wrap">
                            <Button
                                variant="primary"
                                disabled={busy || Boolean(mySeat?.ready)}
                                onclick={markReady}
                                data-testid="ready-btn"
                            >
                                {mySeat?.ready ? 'Ready ✓' : 'Ready for next epoch'}
                            </Button>
                            <ExplainTip text={ACTION_TIPS.ready} testid="tip-ready" />
                        </div>
                    </div>
                    {#if selectedWallet && migrateBlockedReason}
                        <p class="blocked-note" data-testid="migrate-blocked-reason" role="status">
                            {migrateBlockedReason}
                        </p>
                    {/if}
                </div>

                {#if coop.lastFitBreakdown}
                    <aside class="fit" data-testid="fit-breakdown">
                        <h3>
                            Fit breakdown
                            <ExplainTip
                                text="TOY score for how well the chosen scheme matches the wallet archetype. Higher is better for this teaching game."
                                testid="tip-fit"
                            />
                        </h3>
                        <p>
                            {coop.lastFitBreakdown.schemeId} on
                            {coop.wallets.find(w => w.id === coop.lastFitBreakdown?.walletId)?.label ??
                                coop.lastFitBreakdown.walletId}:
                            <strong>{coop.lastFitBreakdown.total}</strong>/100
                        </p>
                        <ul>
                            <li>
                                Signature size {coop.lastFitBreakdown.parts.signatureSize}
                                <ExplainTip text={FIT_PART_TIPS.signatureSize} testid="tip-fit-sig" />
                            </li>
                            <li>
                                Key size {coop.lastFitBreakdown.parts.keySize}
                                <ExplainTip text={FIT_PART_TIPS.keySize} testid="tip-fit-key" />
                            </li>
                            <li>
                                State risk {coop.lastFitBreakdown.parts.stateRisk}
                                <ExplainTip text={FIT_PART_TIPS.stateRisk} testid="tip-fit-state" />
                            </li>
                            <li>
                                Impl risk {coop.lastFitBreakdown.parts.implementationRisk}
                                <ExplainTip text={FIT_PART_TIPS.implementationRisk} testid="tip-fit-impl" />
                            </li>
                            <li>
                                Quantum safety {coop.lastFitBreakdown.parts.quantumSafety}
                                <ExplainTip text={FIT_PART_TIPS.quantumSafety} testid="tip-fit-quantum" />
                            </li>
                        </ul>
                    </aside>
                {/if}
            </div>

            <EventLog log={coop.log} headingTip={EVENT_LOG_TIP} />
        </div>
    {/if}
</section>

<style>
    .coop-board {
        width: 100%;
        display: flex;
        flex-direction: column;
        gap: 1rem;
    }
    .header {
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
    }
    .title-row {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        flex-wrap: wrap;
    }
    h2 {
        margin: 0;
        font-size: 1.15rem;
        color: var(--game-accent-200);
    }
    h3 {
        margin: 0 0 0.5rem;
        font-size: 0.95rem;
        color: var(--game-accent-300);
        display: flex;
        align-items: center;
        gap: 0.35rem;
        flex-wrap: wrap;
    }
    .layout {
        display: grid;
        grid-template-columns: minmax(12rem, 1fr) minmax(16rem, 1.4fr) minmax(12rem, 0.9fr);
        gap: 1rem;
    }
    @media (max-width: 900px) {
        .layout {
            grid-template-columns: 1fr;
        }
    }
    .wallets,
    .controls {
        display: flex;
        flex-direction: column;
        gap: 0.6rem;
    }
    .scheme-row {
        display: flex;
        flex-wrap: wrap;
        gap: 0.4rem;
    }
    .scheme-wrap,
    .action-wrap {
        display: inline-flex;
        align-items: center;
        gap: 0.25rem;
    }
    .scheme-btn {
        min-height: 44px;
        padding: 0.4rem 0.65rem;
        border-radius: 0.4rem;
        border: 1px solid #475569;
        background: #0f172a;
        color: #e2e8f0;
        cursor: pointer;
        display: inline-flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 0.15rem;
        touch-action: manipulation;
    }
    .scheme-btn:disabled {
        opacity: 0.45;
        cursor: not-allowed;
    }
    .scheme-btn.active {
        border-color: var(--game-accent-400);
        background: color-mix(in srgb, var(--game-accent-800) 65%, #0f172a);
        box-shadow: 0 0 0 1px var(--game-accent-500);
    }
    .scheme-btn:focus-visible {
        outline: 2px solid var(--game-accent-400);
        outline-offset: 2px;
    }
    .health {
        font-size: 0.7rem;
        color: #94a3b8;
    }
    .blocked-note {
        margin: 0.5rem 0 0;
        font-size: 0.8rem;
        color: #fbbf24;
    }
    .action-row {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
        margin-top: 0.75rem;
        align-items: center;
    }
    .fit {
        padding: 0.75rem;
        border-radius: 0.5rem;
        border: 1px solid color-mix(in srgb, var(--game-accent-500) 35%, transparent);
        background: color-mix(in srgb, var(--game-accent-900) 30%, transparent);
        font-size: 0.85rem;
    }
    .fit ul {
        margin: 0.4rem 0 0;
        padding-left: 1.1rem;
        color: #94a3b8;
    }
    .fit li {
        display: flex;
        align-items: center;
        gap: 0.35rem;
        flex-wrap: wrap;
    }
    .fit p {
        margin: 0;
    }
</style>
