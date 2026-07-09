<script lang="ts">
    import type { Snippet } from 'svelte';

    type Props = {
        children: Snippet;
        class?: string;
    };

    let { children, class: className = '' }: Props = $props();
</script>

<main class={['app-root', className].filter(Boolean).join(' ')}>
    {@render children()}
</main>

<style>
    .app-root {
        min-height: 100%;
    }
</style>
