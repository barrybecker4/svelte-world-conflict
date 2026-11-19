<script lang="ts">
    import { formatTimer } from '#lib/game/timer.js';
    import { TIMER_WARNING_SECONDS } from '#lib/game/constants.js';

    interface Props {
        turnStatusText?: string;
        showTurnStatus?: boolean;
        secsRemaining?: number | null;
        error?: string | null;
        reserveAiThinkingBar?: boolean;
        aiThinkingBarActive?: boolean;
        aiProgress?: number;
        layout?: 'top' | 'panel';
    }

    let {
        turnStatusText = '',
        showTurnStatus = true,
        secsRemaining = null,
        error = null,
        reserveAiThinkingBar = false,
        aiThinkingBarActive = false,
        aiProgress = 0,
        layout = 'top'
    }: Props = $props();

    const timerWarning = $derived(
        secsRemaining != null && secsRemaining > 0 && secsRemaining <= TIMER_WARNING_SECONDS
    );
</script>

<div class="turn-info" class:turn-info--panel={layout === 'panel'} data-testid="play-turn-info">
    <header class="turn-head">
        {#if showTurnStatus && turnStatusText}
            <p data-testid="turn-status">{turnStatusText}</p>
        {/if}
        {#if secsRemaining != null}
            <p class="turn-timer" class:warning={timerWarning} data-testid="header-turn-timer">
                {formatTimer(secsRemaining)}
            </p>
        {/if}
        {#if error}
            <p class="turn-error">{error}</p>
        {/if}
    </header>
    {#if reserveAiThinkingBar}
        <div
            class="thinking"
            class:thinking--idle={!aiThinkingBarActive}
            data-testid="ai-thinking"
            role={aiThinkingBarActive ? 'status' : undefined}
            aria-live={aiThinkingBarActive ? 'polite' : undefined}
            aria-hidden={aiThinkingBarActive ? undefined : true}
        >
            <p class="thinking-label">Computer is thinking… {Math.round(aiProgress * 100)}%</p>
            <div
                class="thinking-track"
                role="progressbar"
                aria-label="Computer is thinking"
                aria-valuemin="0"
                aria-valuemax="100"
                aria-valuenow={Math.round(aiProgress * 100)}
            >
                <div class="thinking-fill" style:width="{aiProgress * 100}%"></div>
            </div>
        </div>
    {/if}
</div>

<style>
    .turn-info {
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
        flex-shrink: 0;
    }

    .turn-head {
        display: flex;
        flex-wrap: wrap;
        align-items: baseline;
        justify-content: space-between;
        gap: 0.5rem 1rem;
    }

    .turn-info--panel .turn-head {
        flex-direction: column;
        align-items: stretch;
        gap: 0.65rem;
    }

    .turn-head p {
        margin: 0;
        color: #cbd5e1;
    }

    .turn-timer {
        font-weight: 700;
        font-variant-numeric: tabular-nums;
        color: #fbbf24;
        font-size: 1.1rem;
    }

    .turn-info--panel .turn-timer {
        font-size: 1.75rem;
    }

    .turn-timer.warning {
        color: #f87171;
    }

    .turn-error {
        color: #fca5a5;
        width: 100%;
    }

    .thinking {
        display: flex;
        flex-direction: column;
        gap: 0.4rem;
    }

    .thinking--idle {
        visibility: hidden;
    }

    .thinking-label {
        margin: 0;
        color: #e2e8f0;
        font-size: 0.95rem;
    }

    .thinking-track {
        height: 0.5rem;
        border-radius: 999px;
        background: #1e293b;
        border: 1px solid #334155;
        overflow: hidden;
    }

    .thinking-fill {
        height: 100%;
        background: var(--game-accent);
        border-radius: 999px;
        transition: width 80ms linear;
    }
</style>
