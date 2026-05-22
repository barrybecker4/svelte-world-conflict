<script lang="ts">
    import type { Snippet } from 'svelte';

    interface Props {
        title: string;
        open?: boolean;
        children: Snippet;
    }

    let { title, open = false, children }: Props = $props();
</script>

<details class="group mt-2" {open}>
    <summary
        class="flex cursor-pointer list-none select-none items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-stone-500 [&::-webkit-details-marker]:hidden"
    >
        <span
            class="inline-block w-3 shrink-0 text-[10px] text-stone-500 transition-transform group-open:rotate-90"
            aria-hidden="true">▶</span>
        {title}
    </summary>
    {@render children()}
</details>
