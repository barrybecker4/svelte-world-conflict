<script lang="ts">
    import { Button } from 'shared-ui';
    import ToyBadge from '#lib/components/lab/ToyBadge.svelte';
    import ExplainTip from '#lib/components/lab/ExplainTip.svelte';
    import type { CoopAction, CoopState } from '#lib/core/coop/types.js';
    import { COOP_SCHEMES } from '#lib/core/coop/types.js';
    import type { SchemeId } from '#lib/core/types.js';
    import { audioSystem, SOUNDS } from '#lib/client/audio/index.js';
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
    }

    let { coop, mySlotIndex, onAction, onRematch, planningSeconds = 0, busy = false }: Props = $props();

    let selectedWalletId = $state<string | null>(null);
    let timerLeft = $state(0);
    let timerId: ReturnType<typeof setInterval> | null = null;

    const mySeat = $derived(
        mySlotIndex === null ? null : (coop.seats.find(seat => seat.slotIndex === mySlotIndex) ?? null)
    );
    const isEnded = $derived(coop.phase === 'won' || coop.phase === 'lost');
    const quantumPct = $derived(Math.min(100, Math.round((coop.quantumLevel / coop.qDayThreshold) * 100)));
    const migratedValue = $derived(
        coop.wallets.filter(wallet => wallet.migrated).reduce((sum, wallet) => sum + wallet.value, 0)
    );
    const totalValue = $derived(coop.wallets.reduce((sum, wallet) => sum + wallet.value, 0));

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
        if (mySlotIndex === null || !selectedWalletId || busy || isEnded) return;
        playUi(SOUNDS.MIGRATE);
        await onAction({
            type: 'migrate',
            walletId: selectedWalletId,
            seatIndex: mySlotIndex
        });
    }

    async function research(scheme: SchemeId) {
        if (mySlotIndex === null || busy || isEnded) return;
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
            <h2>Migrate Before Q-Day</h2>
            <ToyBadge />
            <ExplainTip
                text="TOY co-op: migrate wallets to PQ schemes before quantum level hits the Q-Day threshold. Fit scores teach size/state tradeoffs — not real crypto advice."
            />
        </div>
        <div class="meters" data-testid="coop-meters">
            <div class="meter">
                <span>Epoch {coop.epoch}/{coop.maxEpochs}</span>
            </div>
            <div class="meter quantum" aria-label="Quantum level {coop.quantumLevel} of {coop.qDayThreshold}">
                <span>Quantum {coop.quantumLevel}/{coop.qDayThreshold}</span>
                <div class="bar" role="presentation">
                    <div class="fill" style="width: {quantumPct}%"></div>
                </div>
            </div>
            <div class="meter">
                <span>Block bytes {coop.blockBytesRemaining}</span>
            </div>
            <div class="meter">
                <span>Migrated {migratedValue}/{totalValue}</span>
            </div>
            {#if planningSeconds > 0 && !isEnded}
                <div class="meter" data-testid="planning-timer">Timer {timerLeft}s</div>
            {/if}
        </div>
    </header>

    {#if isEnded}
        <EndRecap {coop} {onRematch} />
    {:else}
        <div class="layout">
            <div class="wallets" data-testid="wallet-list">
                <h3>Wallets</h3>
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
                    <h3>Choose scheme {selectedWalletId ? `for ${selectedWalletId}` : ''}</h3>
                    <div class="scheme-row">
                        {#each COOP_SCHEMES as scheme (scheme)}
                            <button
                                type="button"
                                class="scheme-btn"
                                data-testid={`scheme-${scheme}`}
                                disabled={busy || !selectedWalletId}
                                onclick={() => chooseScheme(scheme)}
                            >
                                {scheme}
                                <span class="health">{coop.schemeHealth[scheme]}</span>
                            </button>
                        {/each}
                    </div>
                    <div class="action-row">
                        <Button
                            variant="primary"
                            disabled={busy || !selectedWalletId}
                            onclick={migrateSelected}
                            data-testid="migrate-btn"
                        >
                            Migrate
                        </Button>
                        <Button
                            variant="secondary"
                            disabled={busy || coop.researchPool <= 0}
                            onclick={() => research('ml-dsa')}
                            data-testid="research-btn"
                        >
                            Research (+health) · pool {coop.researchPool}
                        </Button>
                        <Button
                            variant="primary"
                            disabled={busy || Boolean(mySeat?.ready)}
                            onclick={markReady}
                            data-testid="ready-btn"
                        >
                            {mySeat?.ready ? 'Ready ✓' : 'Ready for next epoch'}
                        </Button>
                    </div>
                </div>

                {#if coop.lastFitBreakdown}
                    <aside class="fit" data-testid="fit-breakdown">
                        <h3>Fit breakdown</h3>
                        <p>
                            {coop.lastFitBreakdown.schemeId} on {coop.lastFitBreakdown.walletId}:
                            <strong>{coop.lastFitBreakdown.total}</strong>/100
                        </p>
                        <ul>
                            <li>Signature size {coop.lastFitBreakdown.parts.signatureSize}</li>
                            <li>Key size {coop.lastFitBreakdown.parts.keySize}</li>
                            <li>State risk {coop.lastFitBreakdown.parts.stateRisk}</li>
                            <li>Impl risk {coop.lastFitBreakdown.parts.implementationRisk}</li>
                            <li>Quantum safety {coop.lastFitBreakdown.parts.quantumSafety}</li>
                        </ul>
                    </aside>
                {/if}
            </div>

            <EventLog log={coop.log} />
        </div>
    {/if}
</section>

<style>
    .coop-board {
        width: min(64rem, 100%);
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
        font-size: 1.35rem;
        color: var(--game-accent-200);
    }
    h3 {
        margin: 0 0 0.5rem;
        font-size: 0.95rem;
        color: var(--game-accent-300);
    }
    .meters {
        display: flex;
        flex-wrap: wrap;
        gap: 0.75rem;
        font-size: 0.85rem;
        color: #cbd5e1;
    }
    .meter {
        min-height: 44px;
        display: inline-flex;
        align-items: center;
        gap: 0.4rem;
        padding: 0.35rem 0.6rem;
        border-radius: 0.4rem;
        background: color-mix(in srgb, #0f172a 80%, transparent);
        border: 1px solid #334155;
    }
    .quantum .bar {
        width: 5rem;
        height: 0.4rem;
        border-radius: 999px;
        background: #1e293b;
        overflow: hidden;
    }
    .quantum .fill {
        height: 100%;
        background: linear-gradient(90deg, #14b8a6, #f59e0b, #ef4444);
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
    .scheme-btn:focus-visible {
        outline: 2px solid var(--game-accent-400);
        outline-offset: 2px;
    }
    .health {
        font-size: 0.7rem;
        color: #94a3b8;
    }
    .action-row {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
        margin-top: 0.75rem;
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
    .fit p {
        margin: 0;
    }
</style>
