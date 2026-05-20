<script lang="ts">
    import '../app.css';
    import LegalFooter from '$lib/components/LegalFooter.svelte';

    let { children } = $props();
</script>

<div class="app-shell">
    {@render children()}
    <LegalFooter />
</div>

<style>
    .app-shell {
        min-height: 100dvh;
        display: flex;
        flex-direction: column;
    }
</style>
