<script lang="ts">
    import { page } from '$app/stores';
    import { LoginForm } from 'shared-ui';
    import { GAME_TITLE } from '$lib/config/gameBranding';

    const nextPath = $derived($page.url.searchParams.get('next') ?? '');
    const reason = $derived($page.url.searchParams.get('reason') ?? '');
</script>

<svelte:head>
    <title>Sign in — {GAME_TITLE}</title>
</svelte:head>

<main class="login-page">
    {#if reason === 'auth-setup'}
        <p class="login-setup-hint">
            Host sign-in needs <code>SESSION_SIGNING_SECRET</code> in the repo root <code>.dev.vars</code> and
            <code>npm run dev:wrangler -w depths-and-dragons</code> (open <code>http://localhost:5177</code>).
        </p>
    {/if}
    <LoginForm
        title="Sign in to host a game"
        subtitle="Enter your email and we will send a one-time link. Guests can join games without signing in."
        nextPath={nextPath}
    />
    <p class="legal-links">
        By signing in you agree to our
        <a href="/terms">Terms of Service</a> and <a href="/privacy">Privacy Policy</a>.
    </p>
    <p class="back-link"><a href="/">Back to home</a></p>
</main>

<style>
    .login-page {
        flex: 1;
        display: flex;
        flex-direction: column;
        justify-content: center;
        padding: 2rem 1rem;
    }
    .legal-links {
        text-align: center;
        margin-top: 1rem;
        font-size: 0.8rem;
        color: var(--text-tertiary, #64748b);
    }

    .legal-links a {
        color: var(--text-tertiary, #64748b);
        text-decoration: underline;
    }

    .legal-links a:hover {
        color: var(--text-secondary, #94a3b8);
    }

    .back-link {
        text-align: center;
        margin-top: 1.5rem;
        font-size: 0.9rem;
    }
    .login-setup-hint {
        max-width: 28rem;
        margin: 0 auto 1.25rem;
        padding: 0.75rem 1rem;
        border-radius: 0.375rem;
        background: rgba(251, 191, 36, 0.12);
        border: 1px solid rgba(251, 191, 36, 0.35);
        font-size: 0.85rem;
        line-height: 1.45;
    }
    .login-setup-hint code {
        font-size: 0.8rem;
    }
</style>
