<script lang="ts">
    import type { DmPhase } from '$lib/client/dmPhase';
    import { connectionHint, dmPhaseLabel } from '$lib/client/dmPhase';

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
    const hint = $derived(connectionHint(connected, sessionConnected));
</script>

<div class="flex flex-wrap items-center gap-2 text-xs text-stone-400">
    <span class={connected ? 'text-green-500' : 'text-red-500'} title={hint}>●</span>
    <span title={hint}>{connected ? 'Connected' : 'Disconnected'}</span>
    {#if statusLabel}
        <span class={phase === 'error' ? 'text-red-400' : 'text-amber-400'}>{statusLabel}</span>
    {/if}
</div>
