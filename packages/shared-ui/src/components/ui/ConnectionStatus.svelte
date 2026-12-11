<!-- src/lib/components/shared/ConnectionStatus.svelte -->
<script lang="ts">
    interface Props {
        isConnected?: boolean;
        reconnecting?: boolean;
        /** First connection attempt still in flight: neutral state instead of a red "Offline". */
        connecting?: boolean;
        /** Match is over and live sync was closed on purpose: neutral state instead of "Offline". */
        finished?: boolean;
        size?: 'sm' | 'md' | 'lg';
    }

    let {
        isConnected = false,
        reconnecting = false,
        connecting = false,
        finished = false,
        size = 'md'
    }: Props = $props();

    const showFinished = $derived(finished);
    const showConnecting = $derived(connecting && !isConnected && !reconnecting && !finished);
    const showReconnecting = $derived(reconnecting && !finished);
</script>

<div
    class="connection-pill"
    class:connected={isConnected && !reconnecting && !finished}
    class:reconnecting={showReconnecting}
    class:connecting={showConnecting || showFinished}
    class:disconnected={!isConnected && !reconnecting && !showConnecting && !showFinished}
>
    {#if showFinished}
        <span class="dot"></span>
        <span class="label">Finished</span>
    {:else if showReconnecting}
        <span class="dot spinning"></span>
        <span class="label">Reconnecting</span>
    {:else if showConnecting}
        <span class="dot pulsing"></span>
        <span class="label">Connecting</span>
    {:else}
        <span class="dot"></span>
        <span class="label">{isConnected ? 'Live' : 'Offline'}</span>
    {/if}
</div>

<style>
    .connection-pill {
        display: inline-flex;
        align-items: center;
        gap: 0.35rem;
        border-radius: 20px;
        padding: 0.3rem 0.7rem;
        font-size: 0.72rem;
        font-weight: 600;
    }

    .connection-pill.connected {
        background: rgba(34, 197, 94, 0.1);
        border: 1px solid rgba(34, 197, 94, 0.3);
        color: #4ade80;
    }

    .connection-pill.connected .dot {
        background: var(--color-success);
    }

    .connection-pill.disconnected {
        background: rgba(239, 68, 68, 0.1);
        border: 1px solid rgba(239, 68, 68, 0.3);
        color: var(--text-error);
    }

    .connection-pill.disconnected .dot {
        background: var(--color-error);
    }

    .connection-pill.reconnecting {
        background: rgba(251, 191, 36, 0.1);
        border: 1px solid rgba(251, 191, 36, 0.3);
        color: var(--color-warning);
    }

    .connection-pill.reconnecting .dot {
        background: var(--color-warning);
    }

    .connection-pill.connecting {
        background: rgba(148, 163, 184, 0.1);
        border: 1px solid var(--border-light);
        color: var(--text-tertiary);
    }

    .connection-pill.connecting .dot {
        background: var(--text-tertiary);
    }

    .dot {
        width: 6px;
        height: 6px;
        border-radius: 50%;
        flex-shrink: 0;
    }

    .dot.spinning {
        animation: spin 1s linear infinite;
    }

    .dot.pulsing {
        animation: pulse 1.2s ease-in-out infinite;
    }

    @media (prefers-reduced-motion: reduce) {
        .dot.pulsing {
            animation: none;
        }
    }

    @keyframes pulse {
        0%,
        100% {
            opacity: 1;
        }
        50% {
            opacity: 0.3;
        }
    }

    @keyframes spin {
        0% {
            transform: rotate(0deg);
        }
        100% {
            transform: rotate(360deg);
        }
    }
</style>
