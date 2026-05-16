<script lang="ts">
    interface Props {
        status: string;
        onPause?: () => void;
        onResume?: () => void;
    }

    let { status, onPause, onResume }: Props = $props();
</script>

<div class="flex gap-2">
    {#if status === 'ACTIVE'}
        <button
            type="button"
            class="rounded border border-stone-600 px-3 py-1 text-xs text-stone-300 hover:bg-stone-800"
            onclick={() => onPause?.()}
        >
            Pause adventure
        </button>
    {:else if status === 'PAUSED'}
        <button
            type="button"
            class="rounded bg-amber-800 px-3 py-1 text-xs text-amber-50 hover:bg-amber-700"
            onclick={() => onResume?.()}
        >
            Resume
        </button>
        <span class="text-xs text-amber-400">Game paused</span>
    {/if}
</div>
