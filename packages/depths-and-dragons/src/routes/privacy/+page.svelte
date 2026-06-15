<script lang="ts">
    import { GAME_TITLE } from '$lib/config/gameBranding';
    import LegalPage from '$lib/components/shared/LegalPage.svelte';
    let { data } = $props();
</script>

<LegalPage title="Privacy Policy — {GAME_TITLE}" html={data.html} />
