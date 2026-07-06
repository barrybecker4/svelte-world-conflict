<!-- src/lib/components/shared/ConnectionStatus.svelte -->
<script lang="ts">
    interface Props {
        isConnected?: boolean;
        reconnecting?: boolean;
        size?: 'sm' | 'md' | 'lg';
    }

    let { isConnected = false, reconnecting = false, size = 'md' }: Props = $props();
</script>

<div
    class="connection-pill"
    class:connected={isConnected && !reconnecting}
    class:reconnecting
    class:disconnected={!isConnected && !reconnecting}
>
    {#if reconnecting}
        <span class="dot spinning"></span>
        <span class="label">Reconnecting</span>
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

    .dot {
        width: 6px;
        height: 6px;
        border-radius: 50%;
        flex-shrink: 0;
    }

    .dot.spinning {
        animation: spin 1s linear infinite;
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
