<script lang="ts">
    import type { DmPhase } from '#lib/client/dmPhase.js';
    import { connectionHint, dmPhaseLabel } from '#lib/client/dmPhase.js';

    interface Props {
        phase?: DmPhase;
        dmError?: string | null;
        connected?: boolean;
        sessionConnected?: boolean;
    }

    let { phase = 'idle', dmError = null, connected = false, sessionConnected = false }: Props = $props();

    const statusLabel = $derived(dmPhaseLabel(phase, dmError));
    const hint = $derived(connectionHint(connected, sessionConnected));
</script>

<div class="conn-pill {connected ? 'connected' : 'disconnected'}" title={hint}>
    <span class="conn-dot"></span>
    <span class="conn-label">{connected ? 'Live' : 'Offline'}</span>
    {#if statusLabel}
        <span class="dm-phase {phase === 'error' ? 'phase-error' : 'phase-active'}">{statusLabel}</span>
    {/if}
</div>

<style>
    .conn-pill {
        display: flex;
        align-items: center;
        gap: 0.3rem;
        font-size: 0.62rem;
    }

    .conn-dot {
        width: 5px;
        height: 5px;
        border-radius: 50%;
        flex-shrink: 0;
    }

    .conn-label {
        font-weight: 600;
        white-space: nowrap;
    }

    .connected .conn-dot {
        background: #22c55e;
        box-shadow: 0 0 4px rgba(34, 197, 94, 0.6);
        animation: pulse-dot 2s ease-in-out infinite;
    }

    .connected .conn-label {
        color: #22c55e;
    }

    .disconnected .conn-dot {
        background: #ef4444;
    }

    .disconnected .conn-label {
        color: #ef4444;
    }

    .dm-phase {
        white-space: nowrap;
    }

    .phase-error {
        color: #f87171;
    }

    .phase-active {
        color: #fbbf24;
    }

    @keyframes pulse-dot {
        0%,
        100% {
            opacity: 1;
        }
        50% {
            opacity: 0.4;
        }
    }
</style>
