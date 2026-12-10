<script lang="ts">
    import { AudioButton, ConnectionStatus, FeedbackButton, FeedbackDialog, IconButton } from 'shared-ui';
    import ToyBadge from '#lib/components/lab/ToyBadge.svelte';
    import ExplainTip from '#lib/components/lab/ExplainTip.svelte';
    import { audioSystem, SOUNDS } from '#lib/client/audio/index.js';
    import { VERSION } from '#lib/version.js';
    import { METER_TIPS } from '#lib/coop/coopTooltipCopy.js';
    import { getDifficultyPreset } from '#lib/core/coop/difficulty.js';
    import type { CoopState } from '#lib/core/coop/types.js';

    interface Props {
        coop: CoopState;
        planningSeconds?: number;
        timerLeft?: number;
        isConnected?: boolean;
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
    const difficultyLabel = $derived(getDifficultyPreset(coop.difficulty).label);
    const migrationsLeft = $derived(
        coop.migrationsPerEpoch === null ? null : Math.max(0, coop.migrationsPerEpoch - coop.migrationsThisEpoch)
    );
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
        <div class="meter" data-testid="meter-difficulty">
            <span>Difficulty {difficultyLabel}</span>
            <ExplainTip text={METER_TIPS.difficulty} testid="tip-difficulty" />
        </div>
        <div class="meter" data-testid="meter-epoch">
            <span>Epoch {coop.epoch}/{coop.maxEpochs}</span>
            <ExplainTip text={METER_TIPS.epoch} testid="tip-epoch" />
        </div>
        {#if migrationsLeft !== null}
            <div class="meter" data-testid="meter-migrations">
                <span>Migrations left {migrationsLeft}/{coop.migrationsPerEpoch}</span>
                <ExplainTip text={METER_TIPS.migrations} testid="tip-migrations" />
            </div>
        {/if}
        <div
            class="meter quantum"
            data-testid="meter-quantum"
            aria-label="Quantum level {coop.quantumLevel} of {coop.qDayThreshold}"
        >
            <span>Quantum {coop.quantumLevel}/{coop.qDayThreshold}</span>
            <div class="bar" role="presentation">
                <div class="fill" style="width: {quantumPct}%"></div>
            </div>
            <ExplainTip text={METER_TIPS.quantum} testid="tip-quantum" />
        </div>
        <div class="meter" data-testid="meter-block-bytes">
            <span>Block bytes {coop.blockBytesRemaining}</span>
            <ExplainTip text={METER_TIPS.blockBytes} testid="tip-block-bytes" />
        </div>
        <div class="meter" data-testid="meter-migrated">
            <span>
                Migrated {migratedValue}/{startingTotal}{#if lostValue > 0}{' '}(−{lostValue} lost){/if}
            </span>
            <ExplainTip text={METER_TIPS.migrated} testid="tip-migrated" />
        </div>
        {#if planningSeconds > 0 && !isGameOver}
            <div class="meter" data-testid="planning-timer">
                <span>Timer {timerLeft}s</span>
                <ExplainTip text={METER_TIPS.timer} testid="tip-timer" />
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
            <ConnectionStatus {isConnected} size="sm" />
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
        min-height: 100%;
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
        font-size: 0.75rem;
        color: #9ca3af;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        margin-bottom: 0.35rem;
    }

    .meters {
        display: flex;
        flex-direction: column;
        gap: 0.45rem;
    }

    .meter {
        min-height: 44px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.4rem;
        padding: 0.35rem 0.55rem;
        border-radius: 0.4rem;
        background: color-mix(in srgb, #0f172a 80%, transparent);
        border: 1px solid #334155;
        font-size: 0.85rem;
        color: #cbd5e1;
    }

    .quantum .bar {
        flex: 1;
        max-width: 5rem;
        height: 0.4rem;
        border-radius: 999px;
        background: #1e293b;
        overflow: hidden;
    }

    .quantum .fill {
        height: 100%;
        background: linear-gradient(90deg, #14b8a6, #f59e0b, #ef4444);
    }

    .icon-buttons {
        display: flex;
        gap: 0.5rem;
        padding-top: 0.75rem;
        border-top: 1px solid #374151;
        margin-top: auto;
        flex-wrap: wrap;
    }

    .connection-status-bottom {
        padding-top: 0.5rem;
        border-top: 1px solid #374151;
    }
</style>
