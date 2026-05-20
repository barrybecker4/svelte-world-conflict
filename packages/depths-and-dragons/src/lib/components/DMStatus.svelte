<script lang="ts">
    import type { DmPhase } from '$lib/client/dmPhase';
    import { dmPhaseLabel } from '$lib/client/dmPhase';

    interface Props {
        phase?: DmPhase;
        dmError?: string | null;
        connected?: boolean;
        sessionConnected?: boolean;
    }

    let {
        phase = 'idle',
        dmError = null,
        connected = false,
        sessionConnected = false
    }: Props = $props();

    const statusLabel = $derived(dmPhaseLabel(phase, dmError));
    const connectionHint = $derived(
        connected
            ? sessionConnected
                ? 'DM session'
                : 'Game sync only (no DM session)'
            : 'Disconnected'
    );
</script>

<div class="flex flex-wrap items-center gap-2 text-xs text-stone-400">
    <span class={connected ? 'text-green-500' : 'text-red-500'} title={connectionHint}>●</span>
    <span title={connectionHint}>{connected ? 'Connected' : 'Disconnected'}</span>
    {#if statusLabel}
        <span class={phase === 'error' ? 'text-red-400' : 'text-amber-400'}>{statusLabel}</span>
    {/if}
</div>
