<script lang="ts">
    import { setContext } from 'svelte';
    import '../app.css';
    import { AppRootLayout, DRAGGABLE_MODALS_CONTEXT } from 'shared-ui';

    let { children } = $props();

    setContext(DRAGGABLE_MODALS_CONTEXT, true);
</script>

<AppRootLayout>{@render children()}</AppRootLayout>
