<script lang="ts">
    import { page } from '$app/state';
    import { LoginForm } from 'shared-ui';

    let { data } = $props();

    const nextPath = $derived(page.url.searchParams.get('next') ?? '/profile');
</script>

<svelte:head>
    <title>Sign in — Multiplayer Games</title>
</svelte:head>

<main class="login-page">
    {#if data.sessionNotShared}
        <p class="login-note">
            The game did not accept the account session, so this page stopped redirecting. Request a new sign-in link.
            If you land here again, account and the game are not sharing the same session secret or AUTH_KV.
        </p>
    {/if}
    <LoginForm
        title="Sign in with email"
        subtitle="We will email a one-time link. No password. Guests can still play every game without signing in."
        {nextPath}
    />
    <p class="back-link"><a href="/">Back to account home</a></p>
</main>

<style>
    .login-page {
        flex: 1;
        display: flex;
        flex-direction: column;
        justify-content: center;
        padding: 2rem 1rem;
    }
    .back-link {
        text-align: center;
        margin-top: 1.5rem;
        font-size: 0.9rem;
    }
    .login-note {
        max-width: 24rem;
        margin: 0 auto 1rem;
        color: var(--text-error, #f87171);
        font-size: 0.9rem;
    }
</style>
