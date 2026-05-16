<script lang="ts">
    interface Props {
        thinking?: boolean;
        connected?: boolean;
    }

    let { thinking = false, connected = false }: Props = $props();
</script>

<div class="flex items-center gap-2 text-xs text-stone-400">
    <span class={connected ? 'text-green-500' : 'text-red-500'}>●</span>
    <span>{connected ? 'Connected' : 'Disconnected'}</span>
    {#if thinking}
        <span class="text-amber-400">DM is weaving the tale…</span>
    {/if}
</div>
