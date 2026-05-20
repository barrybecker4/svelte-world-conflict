<script lang="ts">
    import type { Snippet } from 'svelte';

    interface Props {
        children: Snippet;
    }

    let { children }: Props = $props();
</script>

<div class="sheet-grid">
    {@render children()}
</div>

<style>
    .sheet-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(280px, 280px));
        gap: 0.75rem;
        justify-content: start;
    }
</style>
