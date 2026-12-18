<script lang="ts">
    import { AudioButton, ConnectionStatus, FeedbackButton, FeedbackDialog, IconButton } from 'shared-ui';
    import ToyBadge from '#lib/components/lab/ToyBadge.svelte';
    import { audioSystem, SOUNDS } from '#lib/client/audio/index.js';
    import { VERSION } from '#lib/version.js';
    import { METER_TIPS } from '#lib/coop/coopTooltipCopy.js';
    import { getDifficultyPreset } from '#lib/core/coop/difficulty.js';
    import type { CoopState } from '#lib/core/coop/types.js';
    import WarningFilmstrip from './WarningFilmstrip.svelte';

    interface Props {
        coop: CoopState;
        planningSeconds?: number;
        timerLeft?: number;
        isConnected?: boolean;
        /** Neutral badge while the first socket open is still in flight. */
        connecting?: boolean;
        /** Brief disconnect / poll blip — yellow "Reconnecting" instead of red Offline. */
        reconnecting?: boolean;
        showConnection?: boolean;
        isGameOver?: boolean;
        playerName?: string;
        gameId?: string | null;
        practice?: boolean;
        onShowInstructions?: () => void;
        onResign?: () => void;
    }

    let {
        coop,
        planningSeconds = 0,
        timerLeft = 0,
        isConnected = false,
        connecting = false,
        reconnecting = false,
        showConnection = false,
        isGameOver = false,
        playerName,
        gameId = null,
        practice = false,
        onShowInstructions,
        onResign
    }: Props = $props();

    let showFeedbackDialog = $state(false);

    const quantumPct = $derived(Math.min(100, Math.round((coop.quantumLevel / coop.qDayThreshold) * 100)));
    const migratedValue = $derived(
        coop.wallets.filter(wallet => wallet.migrated).reduce((sum, wallet) => sum + wallet.value, 0)
    );
    const startingTotal = $derived(
        coop.wallets.reduce((sum, wallet) => sum + wallet.value + (wallet.valueLostToExposure ?? 0), 0)
    );
    const lostValue = $derived(coop.wallets.reduce((sum, wallet) => sum + (wallet.valueLostToExposure ?? 0), 0));
    const migratedPct = $derived(startingTotal === 0 ? 0 : Math.round((migratedValue / startingTotal) * 100));
    const difficultyLabel = $derived(getDifficultyPreset(coop.difficulty).label);
    const migrationsLeft = $derived(
        coop.migrationsPerEpoch === null ? null : Math.max(0, coop.migrationsPerEpoch - coop.migrationsThisEpoch)
    );
    const migrationActors = $derived([...new Set(coop.migrationActorsThisEpoch ?? [])]);
</script>

<div class="panel" data-testid="coop-game-info-panel">
    <div class="title-row">
        <h1 class="game-title">Migrate Before Q-Day</h1>
        <ToyBadge />
    </div>

    {#if gameId}
        <p class="game-id">
            <code data-testid="game-id">{gameId}</code>
        </p>
    {:else if practice}
        <p class="mode-label" data-testid="practice-mode-label">Practice · offline</p>
    {/if}

    <div class="meters" data-testid="coop-meters">
        <span class="section-label">Progress</span>
        <div class="meter" data-testid="meter-difficulty" title={METER_TIPS.difficulty}>
            <span class="k">Difficulty</span>
            <strong class="v">{difficultyLabel}</strong>
        </div>
        <div class="meter" data-testid="meter-epoch" title={METER_TIPS.epoch}>
            <span class="k">Epoch</span>
            <strong class="v">{coop.epoch}/{coop.maxEpochs}</strong>
        </div>
        {#if migrationsLeft !== null}
            <div
                class="meter"
                class:warn={migrationsLeft === 0}
                data-testid="meter-migrations"
                title={METER_TIPS.migrations}
            >
                <span class="k">Migrations left</span>
                <strong class="v" data-testid="migrations-left-value">
                    {migrationsLeft}/{coop.migrationsPerEpoch}{#if migrationActors.length > 0}
                        <span class="used-by"> (used by {migrationActors.join(', ')})</span>{/if}
                </strong>
            </div>
        {/if}
        <div
            class="meter meter-bar"
            class:danger={quantumPct >= 70}
            data-testid="meter-quantum"
            title={METER_TIPS.quantum}
            aria-label="Quantum level {coop.quantumLevel} of {coop.qDayThreshold}"
        >
            <div class="meter-head">
                <span class="k">Quantum clock</span>
                <strong class="v">{coop.quantumLevel}/{coop.qDayThreshold}</strong>
            </div>
            <div class="bar" role="presentation">
                <div class="fill quantum-fill" style="width: {quantumPct}%"></div>
            </div>
            <WarningFilmstrip {coop} compact />
        </div>
        <div class="meter" data-testid="meter-block-bytes" title={METER_TIPS.blockBytes}>
            <span class="k">Block bytes</span>
            <strong class="v">{coop.blockBytesRemaining.toLocaleString()} B</strong>
        </div>
        <div class="meter meter-bar" data-testid="meter-migrated" title={METER_TIPS.migrated}>
            <div class="meter-head">
                <span class="k">Value saved</span>
                <strong class="v">
                    {migratedValue}/{startingTotal}{#if lostValue > 0}{' '}<span class="lost">(−{lostValue})</span>{/if}
                </strong>
            </div>
            <div class="bar" role="presentation">
                <div class="fill saved-fill" style="width: {migratedPct}%"></div>
            </div>
        </div>
        {#if planningSeconds > 0 && !isGameOver}
            <div class="meter" data-testid="planning-timer" title={METER_TIPS.timer}>
                <span class="k">Timer</span>
                <strong class="v">{timerLeft}s</strong>
            </div>
        {/if}
    </div>

    <div class="icon-buttons">
        <AudioButton {audioSystem} testSound={SOUNDS.READY} />
        {#if onShowInstructions}
            <IconButton
                title="How to Play"
                aria-label="How to Play"
                onclick={onShowInstructions}
                data-testid="how-to-play-btn"
            >
                ❓
            </IconButton>
        {/if}
        {#if onResign && !isGameOver}
            <IconButton title="Resign" aria-label="Resign" onclick={onResign} data-testid="resign-btn">🏳️</IconButton>
        {/if}
        <FeedbackButton onclick={() => (showFeedbackDialog = true)} />
    </div>

    {#if showConnection}
        <div class="connection-status-bottom" data-testid="connection-status">
            <ConnectionStatus {isConnected} {connecting} {reconnecting} finished={isGameOver} size="sm" />
        </div>
    {/if}
</div>

<FeedbackDialog
    isOpen={showFeedbackDialog}
    gameName="Q-Day"
    gameVersion={VERSION}
    {playerName}
    onclose={() => (showFeedbackDialog = false)}
/>

<style>
    .panel {
        padding: 1rem;
        color: #e5e7eb;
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

    .game-title {
        margin: 0;
        font-size: 1.35rem;
        font-weight: 700;
        background: linear-gradient(135deg, var(--game-accent-200, #5eead4), var(--game-accent-500, #14b8a6));
        background-clip: text;
        -webkit-background-clip: text;
        -webkit-text-fill-color: transparent;
    }

    .game-id {
        margin: 0;
    }

    .game-id code {
        font-size: 0.75rem;
        color: #9ca3af;
        word-break: break-all;
    }

    .mode-label {
        margin: 0;
        font-size: 0.8rem;
        color: #94a3b8;
    }

    .section-label {
        display: block;
        font-size: 0.72rem;
        color: #9ca3af;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        margin-bottom: 0.25rem;
    }

    .meters {
        display: flex;
        flex-direction: column;
        gap: 0.45rem;
    }

    .meter {
        min-height: 40px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.5rem;
        padding: 0.4rem 0.65rem;
        border-radius: 0.45rem;
        background: color-mix(in srgb, #0f172a 85%, transparent);
        border: 1px solid #334155;
        font-size: 0.82rem;
        color: #cbd5e1;
    }

    .meter.warn {
        border-color: color-mix(in srgb, #f59e0b 60%, #334155);
    }

    .meter.danger {
        border-color: color-mix(in srgb, #ef4444 65%, #334155);
    }

    .meter-bar {
        flex-direction: column;
        align-items: stretch;
        gap: 0.35rem;
    }

    .meter-head {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 0.5rem;
    }

    .k {
        color: #94a3b8;
    }

    .v {
        font-variant-numeric: tabular-nums;
        color: #f8fafc;
    }

    .lost {
        color: #f87171;
        font-weight: 600;
    }

    .used-by {
        font-weight: 500;
        color: #94a3b8;
        font-size: 0.78rem;
    }

    .bar {
        width: 100%;
        height: 0.38rem;
        border-radius: 999px;
        background: #1e293b;
        overflow: hidden;
    }

    .fill {
        height: 100%;
        transition: width 0.2s ease;
    }

    .quantum-fill {
        background: linear-gradient(90deg, #14b8a6, #f59e0b, #ef4444);
    }

    .saved-fill {
        background: linear-gradient(90deg, #0d9488, #5eead4);
    }

    .icon-buttons {
        display: flex;
        gap: 0.5rem;
        padding-top: 0.75rem;
        border-top: 1px solid #374151;
        margin-top: 0.25rem;
        flex-wrap: wrap;
    }

    .connection-status-bottom {
        padding-top: 0.5rem;
        border-top: 1px solid #374151;
    }
</style>
