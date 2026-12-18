<script lang="ts">
    import { untrack } from 'svelte';
    import { Button, ConfirmationModal } from 'shared-ui';
    import ToyBadge from '#lib/components/lab/ToyBadge.svelte';
    import { portfolio } from '#lib/core/coop/score.js';
    import { migrationCostBytes, scoreFit } from '#lib/core/coop/fit.js';
    import {
        canRelayBoost,
        canResearch,
        canShield,
        migrationCostForRole,
        NODE_RELAY_BOOST_BYTES
    } from '#lib/core/coop/roles.js';
    import { canStageWallet, isStagedWallet, stagedWallets, unreservedMigrationSlots } from '#lib/core/coop/staging.js';
    import { SCHEME_ALIASES, SCHEME_DISPLAY_NAMES, schemeDisplayName } from '#lib/core/displayNames.js';
    import { REAL_SIZES, SHRINCS_FALLBACK_BYTES } from '#lib/core/sizes/realSizes.js';
    import type { CoopAction, CoopState, PingKind } from '#lib/core/coop/types.js';
    import type { SchemeId } from '#lib/core/types.js';
    import { playCueSequence, soundsForCoopTransition } from '#lib/client/audio/index.js';
    import { ACTION_TIPS, EVENT_LOG_TIP, SCHEME_TIPS } from '#lib/coop/coopTooltipCopy.js';
    import WalletCard from './WalletCard.svelte';
    import RolePanel from './RolePanel.svelte';
    import CoordinationPings from './CoordinationPings.svelte';
    import EventLog from './EventLog.svelte';
    import EndRecap from './EndRecap.svelte';
    import SchemeCheatSheet from './SchemeCheatSheet.svelte';
    import WarningCinema from './WarningCinema.svelte';

    type PendingAction = 'scheme' | 'migrate' | 'research' | 'ready' | 'unready' | null;

    interface Props {
        coop: CoopState;
        mySlotIndex: number | null;
        /** Offline practice: parent applies reduce locally. Online: parent posts to API. */
        onAction: (action: CoopAction) => void | Promise<void>;
        onRematch?: () => void | Promise<void>;
        planningSeconds?: number;
        busy?: boolean;
        /** Read-only view (used while watching animated AI demo playback). */
        readOnly?: boolean;
        /** Keep the board visible after the run ends (demo stepping). */
        suppressRecap?: boolean;
        /** Wallet to emphasize after the latest demo step. */
        highlightWalletId?: string | null;
        /** Override initial Fit Hints visibility (defaults to true on Easy, false on Standard/Hard). */
        defaultShowFitHints?: boolean;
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
        readOnly = false,
        suppressRecap = false,
        highlightWalletId = null,
        defaultShowFitHints,
        timerLeft = $bindable(0)
    }: Props = $props();

    let lastHeard: CoopState | null = null;

    $effect(() => {
        const next = coop;
        untrack(() => {
            if (!lastHeard || lastHeard.seed !== next.seed) {
                lastHeard = next;
                return;
            }
            const cues = soundsForCoopTransition(lastHeard, next);
            lastHeard = next;
            playCueSequence(cues);
        });
    });

    const PQ_SCHEMES: Array<{ id: SchemeId; trait: string }> = [
        { id: 'slh-dsa', trait: 'Stateless hash' },
        { id: 'shrincs', trait: 'Hash · optional state' },
        { id: 'ml-dsa', trait: 'Lattice std' },
        { id: 'falcon', trait: 'Compact lattice' }
    ];

    let selectedWalletId = $state<string | null>(null);
    let showGuide = $state(false);
    let fitHintsOverride = $state<boolean | null>(null);
    let timerId: ReturnType<typeof setInterval> | null = null;
    let pendingAction = $state<PendingAction>(null);
    let overwriteConfirm = $state<{ walletId: string; scheme: SchemeId; stagedBy: string } | null>(null);

    const fitHintsVisible = $derived(fitHintsOverride ?? defaultShowFitHints ?? coop.difficulty === 'easy');
    const mySeat = $derived(
        mySlotIndex === null ? null : (coop.seats.find(seat => seat.slotIndex === mySlotIndex) ?? null)
    );
    const waitingOnHumans = $derived(
        coop.seats.filter(seat => !seat.isAI && !seat.ready && seat.slotIndex !== mySlotIndex)
    );
    const isEnded = $derived(coop.phase === 'won' || coop.phase === 'lost');
    const progress = $derived(portfolio(coop));
    const lastTurn = $derived(coop.quantumLevel + 1 >= coop.qDayThreshold || coop.epoch + 1 >= coop.maxEpochs);
    const actionsDisabled = $derived(busy || pendingAction !== null || readOnly || isEnded);
    const controlsLocked = $derived(actionsDisabled || mySeat?.ready === true);
    const selectedWallet = $derived(coop.wallets.find(wallet => wallet.id === selectedWalletId) ?? null);
    const activeScheme = $derived(
        selectedWallet ? (selectedWallet.migrated ? selectedWallet.scheme : selectedWallet.chosenScheme) : null
    );
    const migrationsLeft = $derived(
        coop.migrationsPerEpoch === null ? null : Math.max(0, coop.migrationsPerEpoch - coop.migrationsThisEpoch)
    );
    const plannedWallets = $derived(stagedWallets(coop));
    const freeSlots = $derived(unreservedMigrationSlots(coop));
    const myPlanned = $derived(mySeat ? plannedWallets.filter(wallet => wallet.stagedBy === mySeat.name) : []);
    const readyBlockedReason = $derived.by<string | null>(() => {
        if (migrationsLeft === null) return null;
        if (myPlanned.length > migrationsLeft) {
            return `You have ${myPlanned.length} planned migration(s) but only ${migrationsLeft} slot(s) left. Migrate or change plans before Ready.`;
        }
        return null;
    });

    function schemeCost(scheme: SchemeId): number {
        const role = mySeat?.role ?? 'wallet-owner';
        const archetype = selectedWallet?.archetype ?? 'exchange-hot';
        return migrationCostForRole(
            scheme,
            coop.schemeHealth[scheme] ?? 100,
            coop.healthCostThreshold,
            role,
            archetype
        );
    }

    function isCostInflated(scheme: SchemeId): boolean {
        return schemeCost(scheme) > migrationCostBytes(scheme);
    }

    const canUseResearch = $derived(mySeat ? canResearch(mySeat.role) : false);
    const canUseBoost = $derived(mySeat ? canRelayBoost(mySeat.role) && !mySeat.abilityUsedThisEpoch : false);
    const canUseShield = $derived(mySeat ? canShield(mySeat.role) && !mySeat.abilityUsedThisEpoch : false);
    const selectedClaimedByOther = $derived(
        selectedWallet?.claimedBySeat != null && mySlotIndex !== null && selectedWallet.claimedBySeat !== mySlotIndex
    );
    const selectedClaimedByMe = $derived(
        selectedWallet?.claimedBySeat != null && selectedWallet.claimedBySeat === mySlotIndex
    );

    const activeSchemeCost = $derived(activeScheme && activeScheme !== 'schnorr' ? schemeCost(activeScheme) : null);

    const activePreviewBreakdown = $derived.by(() => {
        if (selectedWallet && activeScheme && activeScheme !== 'schnorr') {
            return {
                ...scoreFit(selectedWallet.archetype, activeScheme),
                walletId: selectedWallet.id
            };
        }
        return coop.lastFitBreakdown;
    });

    const activeSizeInfo = $derived.by(() => {
        const scheme = activeScheme && activeScheme !== 'schnorr' ? activeScheme : null;
        if (!scheme) return null;
        return REAL_SIZES.find(entry => entry.schemeId === scheme) ?? null;
    });

    const migrateBlockedReason = $derived.by<string | null>(() => {
        if (readOnly) return null;
        if (!selectedWallet) return 'Select a wallet first.';
        if (selectedWallet.migrated) return `${selectedWallet.label} is already migrated.`;
        if (selectedClaimedByOther) {
            const claimer =
                coop.seats.find(seat => seat.slotIndex === selectedWallet.claimedBySeat)?.name ?? 'a teammate';
            return `${selectedWallet.label} is claimed by ${claimer} this epoch.`;
        }
        if (migrationsLeft !== null && migrationsLeft <= 0) {
            const actors = [...new Set(coop.migrationActorsThisEpoch ?? [])];
            return actors.length > 0
                ? `No migrations left this epoch (used by ${actors.join(', ')}).`
                : 'No migrations left this epoch.';
        }
        const scheme = selectedWallet.chosenScheme;
        if (!scheme || scheme === 'schnorr') {
            return 'Pick a post-quantum scheme to plan a migration (plans do not apply until you click Migrate).';
        }
        const cost = schemeCost(scheme);
        if (cost > coop.blockBytesRemaining) {
            return `${schemeDisplayName(scheme)} needs ${cost.toLocaleString()} B (${coop.blockBytesRemaining.toLocaleString()} B left this epoch).`;
        }
        return null;
    });

    const schemeBlockedReason = $derived.by<string | null>(() => {
        if (!selectedWallet || selectedWallet.migrated) return null;
        if (migrationsLeft === 0) return migrateBlockedReason;
        if (isStagedWallet(selectedWallet)) return null;
        if (!canStageWallet(coop, selectedWallet.id)) {
            return `Slot reserved: ${plannedWallets.map(w => w.label).join(', ')}. Migrate or ask the planner to clear the plan.`;
        }
        return null;
    });

    function claimerNameFor(walletId: string): string | null {
        const wallet = coop.wallets.find(entry => entry.id === walletId);
        if (!wallet || wallet.claimedBySeat === null) return null;
        return coop.seats.find(seat => seat.slotIndex === wallet.claimedBySeat)?.name ?? `Seat ${wallet.claimedBySeat}`;
    }

    const researchTarget = $derived.by<SchemeId | null>(() => {
        if (activeScheme && activeScheme !== 'schnorr' && (coop.schemeHealth[activeScheme] ?? 100) < 100) {
            return activeScheme;
        }
        let lowest: SchemeId | null = null;
        let lowestHealth = 100;
        for (const item of PQ_SCHEMES) {
            const health = coop.schemeHealth[item.id] ?? 100;
            if (health < lowestHealth) {
                lowestHealth = health;
                lowest = item.id;
            }
        }
        return lowest;
    });

    $effect(() => {
        if (timerId) {
            clearInterval(timerId);
            timerId = null;
        }
        if (isEnded || readOnly || planningSeconds <= 0 || coop.phase !== 'planning') {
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
        if (readOnly) return;
        selectedWalletId = walletId;
    }

    function selectNextUnmigrated(excludeId: string | null) {
        selectedWalletId = coop.wallets.find(wallet => !wallet.migrated && wallet.id !== excludeId)?.id ?? null;
    }

    async function runAction(kind: Exclude<PendingAction, null>, action: CoopAction) {
        pendingAction = kind;
        try {
            await onAction(action);
        } finally {
            pendingAction = null;
        }
    }

    async function applyChooseScheme(walletId: string, scheme: SchemeId | null) {
        if (mySlotIndex === null || controlsLocked) return;
        await runAction('scheme', {
            type: 'chooseScheme',
            walletId,
            scheme,
            seatIndex: mySlotIndex
        });
    }

    async function chooseScheme(scheme: SchemeId) {
        if (mySlotIndex === null || !selectedWalletId || controlsLocked || !selectedWallet) return;
        if (selectedWallet.migrated) return;
        if (!isStagedWallet(selectedWallet) && !canStageWallet(coop, selectedWallet.id)) return;

        const stager = selectedWallet.stagedBy;
        const myName = mySeat?.name;
        if (
            stager &&
            myName &&
            stager !== myName &&
            selectedWallet.chosenScheme &&
            selectedWallet.chosenScheme !== 'schnorr' &&
            selectedWallet.chosenScheme !== scheme
        ) {
            overwriteConfirm = { walletId: selectedWalletId, scheme, stagedBy: stager };
            return;
        }

        await applyChooseScheme(selectedWalletId, scheme);
    }

    async function confirmOverwrite() {
        if (!overwriteConfirm) return;
        const { walletId, scheme } = overwriteConfirm;
        overwriteConfirm = null;
        await applyChooseScheme(walletId, scheme);
    }

    async function migrateSelected() {
        if (mySlotIndex === null || !selectedWalletId || controlsLocked || migrateBlockedReason !== null) return;
        const migratedId = selectedWalletId;
        await runAction('migrate', {
            type: 'migrate',
            walletId: migratedId,
            seatIndex: mySlotIndex
        });
        selectNextUnmigrated(migratedId);
    }

    async function research(scheme: SchemeId | null) {
        if (mySlotIndex === null || !scheme || controlsLocked || !canUseResearch) return;
        await runAction('research', { type: 'research', scheme, seatIndex: mySlotIndex });
    }

    async function toggleClaim() {
        if (mySlotIndex === null || !selectedWallet || controlsLocked || selectedWallet.migrated) return;
        if (selectedClaimedByOther) return;
        if (selectedClaimedByMe) {
            await onAction({ type: 'unclaimWallet', walletId: selectedWallet.id, seatIndex: mySlotIndex });
            return;
        }
        await onAction({ type: 'claimWallet', walletId: selectedWallet.id, seatIndex: mySlotIndex });
    }

    async function relayBoost() {
        if (mySlotIndex === null || controlsLocked || !canUseBoost) return;
        await onAction({ type: 'relayBoost', seatIndex: mySlotIndex });
    }

    async function shieldSelected() {
        if (mySlotIndex === null || !selectedWallet || controlsLocked || !canUseShield) return;
        if (selectedWallet.migrated || selectedWallet.shielded) return;
        await onAction({ type: 'shieldWallet', walletId: selectedWallet.id, seatIndex: mySlotIndex });
    }

    async function sendPing(kind: PingKind) {
        if (mySlotIndex === null || actionsDisabled) return;
        await onAction({
            type: 'ping',
            seatIndex: mySlotIndex,
            kind,
            walletId: selectedWallet && !selectedWallet.migrated ? selectedWallet.id : undefined,
            scheme:
                kind === 'propose-scheme' || kind === 'need-research'
                    ? selectedWallet?.chosenScheme && selectedWallet.chosenScheme !== 'schnorr'
                        ? selectedWallet.chosenScheme
                        : (researchTarget ?? undefined)
                    : undefined
        });
    }

    async function markReady() {
        if (mySlotIndex === null || controlsLocked || readyBlockedReason) return;
        await runAction('ready', { type: 'markReady', seatIndex: mySlotIndex });
    }

    async function unmarkReady() {
        if (mySlotIndex === null || actionsDisabled || !mySeat?.ready) return;
        await runAction('unready', { type: 'unmarkReady', seatIndex: mySlotIndex });
    }

    function healthTone(health: number): 'good' | 'warn' | 'bad' {
        if (health >= 90) return 'good';
        if (health >= 70) return 'warn';
        return 'bad';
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
            <div class="title-left">
                <h2>Board</h2>
                <ToyBadge />
                {#if !isEnded && !readOnly}
                    <span class="step-cue">
                        {#if mySeat?.ready}
                            Ready — choose Edit plan to make changes.
                        {:else if migrationsLeft === 0}
                            Migration used. Ready to {lastTurn ? 'finish the run' : 'advance the clock'}?
                        {:else if !selectedWallet}
                            1. Select a wallet → 2. Plan a scheme → 3. Migrate
                        {:else if selectedWallet.migrated}
                            Select a wallet to plan the next migration
                        {:else if !activeScheme || activeScheme === 'schnorr'}
                            Choose a post-quantum scheme for <strong>{selectedWallet.label}</strong> (plans; does not migrate
                            yet)
                        {:else}
                            Planned: migrate <strong>{selectedWallet.label}</strong> to
                            <strong>{schemeDisplayName(activeScheme)}</strong> — click Migrate to apply
                        {/if}
                    </span>
                {/if}
            </div>
            {#if !isEnded}
                <div class="board-toggles">
                    <button
                        type="button"
                        class="toggle-btn"
                        class:on={fitHintsVisible}
                        data-testid="fit-hints-toggle"
                        aria-pressed={fitHintsVisible}
                        onclick={() => (fitHintsOverride = !fitHintsVisible)}
                        title="Toggle numeric archetype fit hints before migrating (Off = Challenge mode)"
                    >
                        Fit hints: {fitHintsVisible ? 'On' : 'Off'}
                    </button>
                    <button
                        type="button"
                        class="toggle-btn"
                        class:on={showGuide}
                        data-testid="scheme-guide-toggle"
                        aria-expanded={showGuide}
                        onclick={() => (showGuide = !showGuide)}
                    >
                        {showGuide ? 'Hide scheme guide' : 'Scheme guide'}
                    </button>
                </div>
            {/if}
        </div>
    </header>

    {#if showGuide && !isEnded}
        <SchemeCheatSheet
            schemeHealth={coop.schemeHealth}
            healthCostThreshold={coop.healthCostThreshold}
            onClose={() => (showGuide = false)}
        />
    {/if}

    <WarningCinema {coop} />
    {#if isEnded && !suppressRecap}
        <EndRecap {coop} {onRematch} />
    {:else}
        <div class="layout">
            <div class="wallets" data-testid="wallet-list">
                <div class="col-head">
                    <h3>Wallets</h3>
                    <span class="col-sub">Q={coop.quantumLevel} / {coop.qDayThreshold}</span>
                </div>
                <p class="plan-note" role="status" data-testid="rescue-target" class:urgent={lastTurn}>
                    {#if lastTurn && !isEnded}<strong>Last turn.</strong>{/if}
                    {#if progress.saved >= progress.target}
                        Target met! {progress.saved} saved. Rescue the rest for a higher score.
                    {:else}
                        {progress.saved} saved · {progress.target - progress.saved} more to win
                    {/if}
                </p>
                {#each coop.wallets as wallet (wallet.id)}
                    <WalletCard
                        {wallet}
                        selected={selectedWalletId === wallet.id}
                        quantumLevel={coop.quantumLevel}
                        lossFraction={coop.shorLossFraction}
                        disabled={readOnly}
                        highlighted={highlightWalletId === wallet.id}
                        claimerName={claimerNameFor(wallet.id)}
                        onSelect={() => pickWallet(wallet.id)}
                    />
                {/each}
            </div>

            <div class="controls">
                <RolePanel seats={coop.seats} {mySlotIndex} {roleLabel} />
                <CoordinationPings pings={coop.pings} />

                <div class="scheme-picker" data-testid="scheme-picker">
                    <div class="col-head">
                        <h3>
                            {#if selectedWallet && !selectedWallet.migrated}
                                Choose scheme for {selectedWallet.label}
                            {:else}
                                Select a wallet
                            {/if}
                        </h3>
                        <span class="col-sub">{coop.blockBytesRemaining.toLocaleString()} B available</span>
                    </div>

                    {#if plannedWallets.length > 0}
                        <p class="plan-note" data-testid="plan-reminder" role="status">
                            Planned wallets reserve a migration slot. Click <strong>Migrate</strong> to apply — plans do
                            not resolve on Ready.
                            {#if freeSlots !== null}
                                {' '}{freeSlots} unreserved slot{freeSlots === 1 ? '' : 's'} left.
                            {/if}
                        </p>
                    {/if}

                    <div class="scheme-grid">
                        {#each PQ_SCHEMES as scheme (scheme.id)}
                            {@const cost = schemeCost(scheme.id)}
                            {@const health = coop.schemeHealth[scheme.id] ?? 100}
                            {@const unaffordable = cost > coop.blockBytesRemaining}
                            <button
                                type="button"
                                class="scheme-btn"
                                class:active={activeScheme === scheme.id}
                                class:unaffordable
                                aria-pressed={activeScheme === scheme.id}
                                data-testid={`scheme-${scheme.id}`}
                                title={SCHEME_TIPS[scheme.id]}
                                disabled={controlsLocked ||
                                    !selectedWallet ||
                                    selectedWallet.migrated ||
                                    Boolean(schemeBlockedReason)}
                                onclick={() => chooseScheme(scheme.id)}
                            >
                                <div class="scheme-top">
                                    <span class="scheme-name">
                                        <strong>{SCHEME_DISPLAY_NAMES[scheme.id]}</strong>
                                        {#if SCHEME_ALIASES[scheme.id]}
                                            <span class="aka">also {SCHEME_ALIASES[scheme.id]}</span>
                                        {/if}
                                    </span>
                                    <span class="cost" class:over={unaffordable}>
                                        {cost.toLocaleString()} B{#if isCostInflated(scheme.id)}
                                            ↑{/if}
                                    </span>
                                </div>
                                <div class="scheme-bottom">
                                    <span class="trait">{scheme.trait}</span>
                                    <span class={`hp hp-${healthTone(health)}`}>HP {health}</span>
                                </div>
                            </button>
                        {/each}
                    </div>

                    {#if !readOnly}
                        <div class="action-row">
                            <Button
                                variant="primary"
                                disabled={controlsLocked || migrateBlockedReason !== null}
                                loading={pendingAction === 'migrate'}
                                onclick={migrateSelected}
                                data-testid="migrate-btn"
                                title={ACTION_TIPS.migrate}
                            >
                                {#if pendingAction === 'migrate'}
                                    Migrating…
                                {:else if activeSchemeCost !== null && migrateBlockedReason === null}
                                    Migrate ({activeSchemeCost.toLocaleString()} B)
                                {:else}
                                    Migrate
                                {/if}
                            </Button>

                            {#if selectedWallet && isStagedWallet(selectedWallet) && selectedWallet.stagedBy === mySeat?.name}
                                {@const plannedId = selectedWallet.id}
                                <Button
                                    variant="secondary"
                                    disabled={controlsLocked}
                                    onclick={() => applyChooseScheme(plannedId, null)}
                                    data-testid="clear-plan-btn"
                                >
                                    Clear plan
                                </Button>
                            {/if}

                            <Button
                                variant="secondary"
                                disabled={controlsLocked ||
                                    !selectedWallet ||
                                    selectedWallet.migrated ||
                                    selectedClaimedByOther}
                                onclick={toggleClaim}
                                data-testid="claim-btn"
                                title={ACTION_TIPS.claim}
                            >
                                {selectedClaimedByMe ? 'Release claim' : 'Claim wallet'}
                            </Button>

                            {#if canUseResearch}
                                <Button
                                    variant="secondary"
                                    disabled={controlsLocked || coop.researchPool <= 0 || researchTarget === null}
                                    loading={pendingAction === 'research'}
                                    onclick={() => research(researchTarget)}
                                    data-testid="research-btn"
                                    title={ACTION_TIPS.research}
                                >
                                    {#if pendingAction === 'research'}
                                        Researching…
                                    {:else if researchTarget}
                                        Research {schemeDisplayName(researchTarget)} (+10 HP) · pool {coop.researchPool}
                                    {:else}
                                        Research (all 100 HP) · pool {coop.researchPool}
                                    {/if}
                                </Button>
                            {/if}

                            {#if canUseBoost}
                                <Button
                                    variant="secondary"
                                    disabled={controlsLocked}
                                    onclick={relayBoost}
                                    data-testid="relay-boost-btn"
                                    title={ACTION_TIPS.boost}
                                >
                                    Relay boost (+{NODE_RELAY_BOOST_BYTES.toLocaleString()} B)
                                </Button>
                            {/if}

                            {#if canUseShield}
                                <Button
                                    variant="secondary"
                                    disabled={controlsLocked ||
                                        !selectedWallet ||
                                        selectedWallet.migrated ||
                                        selectedWallet.shielded}
                                    onclick={shieldSelected}
                                    data-testid="shield-btn"
                                    title={ACTION_TIPS.shield}
                                >
                                    Shield wallet
                                </Button>
                            {/if}

                            {#if mySeat?.ready}
                                <Button
                                    variant="success"
                                    disabled={actionsDisabled}
                                    loading={pendingAction === 'unready'}
                                    onclick={unmarkReady}
                                    data-testid="ready-btn"
                                    title="You are ready — click to return to planning"
                                >
                                    {pendingAction === 'unready' ? 'Updating…' : 'Ready ✓ · Unready'}
                                </Button>
                            {:else}
                                <Button
                                    variant="primary"
                                    disabled={controlsLocked || readyBlockedReason !== null}
                                    loading={pendingAction === 'ready'}
                                    onclick={markReady}
                                    data-testid="ready-btn"
                                    title={ACTION_TIPS.ready}
                                >
                                    {pendingAction === 'ready' ? 'Marking ready…' : 'Ready for next epoch'}
                                </Button>
                            {/if}
                        </div>

                        <div class="ping-row" data-testid="ping-row" title={ACTION_TIPS.ping}>
                            <span class="ping-label">Ping</span>
                            <button
                                type="button"
                                class="ping-btn"
                                data-testid="ping-focus"
                                disabled={actionsDisabled || !selectedWallet || selectedWallet.migrated}
                                onclick={() => sendPing('focus-wallet')}
                            >
                                Focus
                            </button>
                            <button
                                type="button"
                                class="ping-btn"
                                data-testid="ping-propose"
                                disabled={actionsDisabled || !selectedWallet || selectedWallet.migrated}
                                onclick={() => sendPing('propose-scheme')}
                            >
                                Propose scheme
                            </button>
                            <button
                                type="button"
                                class="ping-btn"
                                data-testid="ping-research"
                                disabled={actionsDisabled}
                                onclick={() => sendPing('need-research')}
                            >
                                Need research
                            </button>
                            <button
                                type="button"
                                class="ping-btn"
                                data-testid="ping-boost"
                                disabled={actionsDisabled}
                                onclick={() => sendPing('need-boost')}
                            >
                                Need boost
                            </button>
                        </div>

                        {#if mySeat?.ready && waitingOnHumans.length > 0}
                            <div class="waiting-banner" data-testid="waiting-on-teammates" role="status">
                                <span>
                                    You’re ready — waiting on
                                    <strong>{waitingOnHumans.map(seat => seat.name).join(', ')}</strong> to finish planning.
                                </span>
                                <button
                                    type="button"
                                    class="unready-btn"
                                    data-testid="unready-btn"
                                    disabled={actionsDisabled}
                                    onclick={unmarkReady}
                                >
                                    Edit plan
                                </button>
                            </div>
                        {:else if readyBlockedReason}
                            <p class="blocked-note" data-testid="ready-blocked-reason" role="status">
                                {readyBlockedReason}
                            </p>
                        {:else if schemeBlockedReason}
                            <p class="blocked-note" data-testid="scheme-blocked-reason" role="status">
                                {schemeBlockedReason}
                            </p>
                        {:else if selectedWallet && migrateBlockedReason}
                            <p class="blocked-note" data-testid="migrate-blocked-reason" role="status">
                                {migrateBlockedReason}
                            </p>
                        {/if}
                    {/if}
                </div>

                {#if activePreviewBreakdown && fitHintsVisible}
                    {@const targetLabel =
                        coop.wallets.find(w => w.id === activePreviewBreakdown.walletId)?.label ??
                        activePreviewBreakdown.walletId}
                    <aside class="fit" data-testid="fit-breakdown">
                        <div class="fit-head">
                            <h4>
                                Fit hint · {schemeDisplayName(activePreviewBreakdown.schemeId)} on {targetLabel}
                            </h4>
                            <strong class="fit-total">{activePreviewBreakdown.total}/100</strong>
                        </div>
                        <div class="fit-bars">
                            {#each [{ label: 'Signature size', score: activePreviewBreakdown.parts.signatureSize }, { label: 'Key size', score: activePreviewBreakdown.parts.keySize }, { label: 'State safety', score: activePreviewBreakdown.parts.stateRisk }, { label: 'Impl simplicity', score: activePreviewBreakdown.parts.implementationRisk }, { label: 'Quantum safety', score: activePreviewBreakdown.parts.quantumSafety }] as row (row.label)}
                                {@const score = Math.max(0, Math.min(100, Number(row.score) || 0))}
                                <div class="fit-row">
                                    <span class="fit-label">{row.label}</span>
                                    <div class="fit-track" role="presentation">
                                        <div
                                            class="fit-fill"
                                            class:fit-low={score < 40}
                                            class:fit-mid={score >= 40 && score < 70}
                                            class:fit-high={score >= 70}
                                            style="width: {score}%"
                                        ></div>
                                    </div>
                                    <span class="fit-num">{score}</span>
                                </div>
                            {/each}
                        </div>
                    </aside>
                {:else if selectedWallet && activeScheme && activeScheme !== 'schnorr' && activeSizeInfo}
                    <aside class="challenge-card" data-testid="challenge-preview">
                        <div class="fit-head">
                            <h4>{activeSizeInfo.label} on {selectedWallet.label}</h4>
                            <button
                                type="button"
                                class="hint-link"
                                onclick={() => (fitHintsOverride = true)}
                                title={ACTION_TIPS.migrate}
                            >
                                Show numeric fit
                            </button>
                        </div>
                        <p class="challenge-line">{SCHEME_TIPS[activeScheme]}</p>
                        <p class="challenge-meta">
                            Real ref: {activeSizeInfo.label} · sig {activeSizeInfo.signatureBytesMax
                                ? `${activeSizeInfo.signatureBytes.toLocaleString()}–${activeSizeInfo.signatureBytesMax.toLocaleString()}`
                                : activeSizeInfo.signatureBytes.toLocaleString()} B · public key {activeSizeInfo.publicKeyBytes.toLocaleString()}
                            B{#if activeScheme === 'shrincs'}
                                · fallback {SHRINCS_FALLBACK_BYTES.toLocaleString()} B (draft may change){:else}
                                · {activeSizeInfo.note}{/if}
                        </p>
                    </aside>
                {/if}
            </div>

            <EventLog log={coop.log} headingTip={EVENT_LOG_TIP} />
        </div>
    {/if}
</section>

<ConfirmationModal
    isOpen={overwriteConfirm !== null}
    title="Replace teammate’s plan?"
    message={overwriteConfirm
        ? `${overwriteConfirm.stagedBy} already planned a migration for this wallet. Replace their plan with ${schemeDisplayName(overwriteConfirm.scheme)}?`
        : ''}
    subMessage="Planned schemes are shared. They do not migrate until someone clicks Migrate."
    confirmText="Replace plan"
    cancelText="Keep theirs"
    variant="warning"
    onconfirm={confirmOverwrite}
    oncancel={() => (overwriteConfirm = null)}
/>

<style>
    .coop-board {
        width: 100%;
        display: flex;
        flex-direction: column;
        gap: 0.9rem;
    }
    .header {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
    }
    .title-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.75rem;
        flex-wrap: wrap;
    }
    .title-left {
        display: flex;
        align-items: center;
        gap: 0.55rem;
        flex-wrap: wrap;
    }
    h2 {
        margin: 0;
        font-size: 1.15rem;
        color: var(--game-accent-200);
    }
    .step-cue {
        font-size: 0.82rem;
        color: #94a3b8;
    }
    .step-cue strong {
        color: #e2e8f0;
    }
    .board-toggles {
        display: flex;
        align-items: center;
        gap: 0.45rem;
        flex-wrap: wrap;
    }
    .toggle-btn {
        min-height: 36px;
        padding: 0.28rem 0.65rem;
        border-radius: 0.4rem;
        border: 1px solid #475569;
        background: #0f172a;
        color: #cbd5e1;
        font-size: 0.78rem;
        font-weight: 600;
        cursor: pointer;
        touch-action: manipulation;
    }
    .toggle-btn.on {
        border-color: var(--game-accent-500);
        background: color-mix(in srgb, var(--game-accent-800) 55%, #0f172a);
        color: #ecfeff;
    }
    .toggle-btn:focus-visible {
        outline: 2px solid var(--game-accent-400);
        outline-offset: 2px;
    }
    .ping-row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.35rem;
        margin-top: 0.55rem;
    }
    .ping-label {
        font-size: 0.72rem;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        color: #94a3b8;
        margin-right: 0.15rem;
    }
    .ping-btn {
        min-height: 32px;
        padding: 0.2rem 0.55rem;
        border-radius: 0.35rem;
        border: 1px solid #475569;
        background: #111827;
        color: #cbd5e1;
        font-size: 0.72rem;
        font-weight: 600;
        cursor: pointer;
        touch-action: manipulation;
    }
    .ping-btn:hover:not(:disabled) {
        border-color: var(--game-accent-500);
        color: #ecfeff;
    }
    .ping-btn:disabled {
        opacity: 0.45;
        cursor: default;
    }
    .ping-btn:focus-visible {
        outline: 2px solid var(--game-accent-400);
        outline-offset: 2px;
    }
    .col-head {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 0.5rem;
        margin-bottom: 0.35rem;
    }
    h3 {
        margin: 0;
        font-size: 0.85rem;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        color: #94a3b8;
    }
    .col-sub {
        font-size: 0.75rem;
        color: var(--game-accent-300);
        font-variant-numeric: tabular-nums;
    }
    .layout {
        display: grid;
        grid-template-columns: minmax(13.5rem, 1.05fr) minmax(18rem, 1.45fr) minmax(12rem, 0.9fr);
        gap: 1rem;
        align-items: start;
    }
    @media (max-width: 960px) {
        .layout {
            grid-template-columns: 1fr;
        }
    }
    .wallets,
    .controls {
        display: flex;
        flex-direction: column;
        gap: 0.65rem;
    }
    .scheme-picker {
        padding: 0.85rem;
        border-radius: 0.55rem;
        border: 1px solid #334155;
        background: color-mix(in srgb, #0f172a 85%, transparent);
        display: flex;
        flex-direction: column;
        gap: 0.65rem;
    }
    .scheme-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 0.5rem;
    }
    @media (max-width: 520px) {
        .scheme-grid {
            grid-template-columns: 1fr;
        }
    }
    .scheme-btn {
        min-height: 54px;
        padding: 0.5rem 0.7rem;
        border-radius: 0.45rem;
        border: 1px solid #475569;
        background: #0b1220;
        color: #e2e8f0;
        cursor: pointer;
        display: flex;
        flex-direction: column;
        gap: 0.25rem;
        text-align: left;
        touch-action: manipulation;
        transition:
            border-color 0.15s ease,
            background-color 0.15s ease;
    }
    .scheme-btn:hover:not(:disabled) {
        border-color: #64748b;
        background: #131f37;
    }
    .scheme-btn:disabled {
        opacity: 0.45;
        cursor: not-allowed;
    }
    .scheme-btn.active {
        border-color: var(--game-accent-400);
        background: color-mix(in srgb, var(--game-accent-800) 60%, #0f172a);
        box-shadow: 0 0 0 1px var(--game-accent-500);
    }
    .scheme-btn.unaffordable:not(:disabled) {
        border-color: color-mix(in srgb, #ef4444 45%, #334155);
    }
    .scheme-btn:focus-visible {
        outline: 2px solid var(--game-accent-400);
        outline-offset: 2px;
    }
    .scheme-top,
    .scheme-bottom {
        display: flex;
        justify-content: space-between;
        align-items: baseline;
        gap: 0.4rem;
        width: 100%;
    }
    .scheme-top {
        align-items: flex-start;
    }
    .scheme-name {
        display: flex;
        flex-direction: column;
        min-width: 0;
        gap: 0.05rem;
    }
    .scheme-name strong {
        font-size: 0.9rem;
        color: #f8fafc;
        line-height: 1.2;
    }
    .scheme-name .aka {
        font-size: 0.72rem;
        font-weight: 600;
        color: #e2e8f0;
        line-height: 1.2;
    }
    .cost {
        font-size: 0.76rem;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
        color: var(--game-accent-200);
    }
    .cost.over {
        color: #fca5a5;
    }
    .trait {
        font-size: 0.72rem;
        color: #94a3b8;
    }
    .hp {
        font-size: 0.7rem;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
    }
    .hp-good {
        color: #5eead4;
    }
    .hp-warn {
        color: #fcd34d;
    }
    .hp-bad {
        color: #fca5a5;
    }
    .action-row {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
        align-items: center;
    }
    .blocked-note {
        margin: 0;
        font-size: 0.8rem;
        color: #fbbf24;
    }
    .plan-note {
        margin: 0;
        font-size: 0.78rem;
        line-height: 1.35;
        color: #93c5fd;
    }
    .plan-note strong {
        color: #e0f2fe;
    }
    .plan-note.urgent {
        color: #fbbf24;
    }
    .waiting-banner {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.65rem;
        flex-wrap: wrap;
        padding: 0.55rem 0.7rem;
        border-radius: 0.45rem;
        border: 1px solid color-mix(in srgb, var(--game-accent-400) 50%, #334155);
        background: color-mix(in srgb, var(--game-accent-900) 35%, #0f172a);
        font-size: 0.8rem;
        color: #e2e8f0;
    }
    .waiting-banner strong {
        color: var(--game-accent-200);
    }
    .unready-btn {
        min-height: 36px;
        padding: 0.25rem 0.65rem;
        border-radius: 0.35rem;
        border: 1px solid #475569;
        background: #1e293b;
        color: #e2e8f0;
        font-size: 0.76rem;
        font-weight: 600;
        cursor: pointer;
    }
    .unready-btn:focus-visible {
        outline: 2px solid var(--game-accent-400);
        outline-offset: 2px;
    }
    .fit,
    .challenge-card {
        padding: 0.75rem 0.85rem;
        border-radius: 0.55rem;
        border: 1px solid color-mix(in srgb, var(--game-accent-500) 35%, #334155);
        background: color-mix(in srgb, var(--game-accent-900) 25%, #0f172a);
        font-size: 0.84rem;
        display: flex;
        flex-direction: column;
        gap: 0.45rem;
    }
    .fit-head {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 0.5rem;
    }
    .fit-head h4 {
        margin: 0;
        font-size: 0.86rem;
        color: var(--game-accent-200);
    }
    .fit-total {
        font-variant-numeric: tabular-nums;
        color: #f8fafc;
        font-size: 0.92rem;
    }
    .fit-bars {
        display: flex;
        flex-direction: column;
        gap: 0.3rem;
    }
    .fit-row {
        display: grid;
        grid-template-columns: minmax(0, 7.5rem) minmax(0, 1fr) minmax(2.25rem, auto);
        gap: 0.5rem;
        align-items: center;
        font-size: 0.76rem;
        color: #cbd5e1;
    }
    .fit-label {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .fit-track {
        height: 0.36rem;
        border-radius: 999px;
        background: #1e293b;
        overflow: hidden;
    }
    .fit-fill {
        height: 100%;
        min-width: 0;
        transition: width 0.15s ease;
    }
    .fit-fill.fit-low {
        background: #f87171;
    }
    .fit-fill.fit-mid {
        background: #fbbf24;
    }
    .fit-fill.fit-high {
        background: #34d399;
    }
    .fit-num {
        text-align: right;
        font-variant-numeric: tabular-nums;
        color: #e2e8f0;
        font-weight: 600;
        min-width: 2.25rem;
    }
    .challenge-line {
        margin: 0;
        color: #cbd5e1;
        line-height: 1.4;
    }
    .challenge-meta {
        margin: 0;
        font-size: 0.75rem;
        color: #94a3b8;
    }
    .hint-link {
        background: transparent;
        border: 1px solid #475569;
        color: var(--game-accent-300);
        border-radius: 0.35rem;
        padding: 0.2rem 0.5rem;
        font-size: 0.74rem;
        cursor: pointer;
    }
    .hint-link:focus-visible {
        outline: 2px solid var(--game-accent-400);
        outline-offset: 2px;
    }
</style>
