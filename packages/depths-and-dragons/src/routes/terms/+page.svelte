<script lang="ts">
    import { GAME_TITLE } from '#lib/config/gameBranding.js';
    import LegalPage from '#lib/components/shared/LegalPage.svelte';
    let { data } = $props();
</script>

<LegalPage title="Terms of Service — {GAME_TITLE}" html={data.html} />
