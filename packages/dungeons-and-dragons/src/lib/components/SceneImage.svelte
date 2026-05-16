<script lang="ts">
    interface Props {
        url?: string | null;
        alt?: string;
    }

    let { url = null, alt = 'Scene illustration' }: Props = $props();
</script>

{#if url}
    <img src={url} {alt} class="max-h-48 w-full rounded-lg object-cover border border-stone-700" />
{:else}
    <div
        class="flex h-24 items-center justify-center rounded-lg border border-dashed border-stone-700 text-xs text-stone-500"
    >
        Scene art appears when the DM paints a new vista
    </div>
{/if}
