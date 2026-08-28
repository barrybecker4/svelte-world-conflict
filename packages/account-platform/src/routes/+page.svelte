<script lang="ts">
    import { Button, BackToGamesLink } from 'shared-ui';

    let { data } = $props();
</script>

<svelte:head>
    <title>Account — Multiplayer Games</title>
</svelte:head>

<main class="home">
    <p class="eyebrow">barrybecker4.org</p>
    <h1>Multiplayer Games account</h1>
    <p class="lede">
        Optional free registration. Guests can always play without an account. Sign in for a persistent display name
        across games, and opt in separately if you want product updates.
    </p>

    <ul class="benefits">
        <li>Keep the same display name on every game and device</li>
        <li>Unlock registered perks as they roll out (better AI, extra options)</li>
        <li>Opt in to a newsletter — never required to create an account</li>
    </ul>

    <div class="actions">
        {#if data.user?.emailVerified}
            <Button onclick={() => (window.location.href = '/profile')}>Manage profile</Button>
            <p class="signed-in">Signed in as {data.user.displayName || data.user.email}</p>
        {:else}
            <Button onclick={() => (window.location.href = '/login')}>Create free account / Sign in</Button>
            {#if !data.authReady}
                <p class="hint">
                    Local auth needs <code>SESSION_SIGNING_SECRET</code> in the repo <code>.dev.vars</code> and
                    <code>npm run dev:wrangler -w account-platform</code>.
                </p>
            {/if}
        {/if}
    </div>

    <p class="catalog">
        <BackToGamesLink />
    </p>
</main>

<style>
    .home {
        max-width: 36rem;
        margin: 0 auto;
        padding: 3rem 1.25rem 4rem;
    }
    .eyebrow {
        text-transform: uppercase;
        letter-spacing: 0.08em;
        font-size: 0.75rem;
        color: #94a3b8;
        margin: 0 0 0.75rem;
    }
    h1 {
        font-size: clamp(1.75rem, 4vw, 2.35rem);
        font-weight: 700;
        margin: 0 0 1rem;
        line-height: 1.2;
    }
    .lede {
        color: #cbd5e1;
        line-height: 1.55;
        margin: 0 0 1.5rem;
    }
    .benefits {
        margin: 0 0 2rem;
        padding-left: 1.25rem;
        color: #e2e8f0;
        line-height: 1.6;
    }
    .actions {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 0.75rem;
    }
    .signed-in {
        margin: 0;
        font-size: 0.9rem;
        color: #94a3b8;
    }
    .hint {
        font-size: 0.85rem;
        color: #fbbf24;
        line-height: 1.45;
        max-width: 28rem;
    }
    .catalog {
        margin-top: 2.5rem;
    }
</style>
