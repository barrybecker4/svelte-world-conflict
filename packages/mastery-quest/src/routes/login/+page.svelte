<script lang="ts">
    import { GAME_TITLE } from '#lib/config/gameBranding.js';
</script>

<svelte:head>
    <title>Sign in — {GAME_TITLE}</title>
</svelte:head>

<main class="login-page">
    <p>Redirecting to account sign-in…</p>
</main>

<style>
    .login-page {
        flex: 1;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 2rem 1rem;
        color: var(--color-text-muted, #a8a29e);
    }
</style>
