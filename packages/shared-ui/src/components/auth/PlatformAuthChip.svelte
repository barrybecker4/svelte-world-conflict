<script lang="ts">
    import Button from '../ui/Button.svelte';

    let {
        user,
        signInUrl,
        accountProfileUrl
    }: {
        user: { displayName: string | null; emailVerified: boolean } | null;
        signInUrl: string;
        accountProfileUrl: string;
    } = $props();

    const displayLabel = $derived(user?.displayName?.trim() || null);
</script>

<div class="platform-auth-chip" data-testid="platform-auth-chip">
    {#if user?.emailVerified}
        <p class="signed-in">
            {#if displayLabel}
                Playing as {displayLabel}.
            {:else}
                Signed in — add a display name on your account.
            {/if}
            <a href={accountProfileUrl}>Manage account</a>
        </p>
    {:else}
        <p class="guest-hint">
            Optional free account — keep your display name across games. Guests can always play.
        </p>
        <Button variant="secondary" onclick={() => (window.location.href = signInUrl)}>
            Create free account / Sign in
        </Button>
    {/if}
</div>

<style>
    .platform-auth-chip {
        max-width: 42rem;
        margin: 0 auto 1.5rem;
        padding: 0 1rem;
        text-align: center;
    }

    .signed-in,
    .guest-hint {
        margin: 0 0 0.75rem;
        font-size: 0.85rem;
        color: var(--color-text-muted, #a8a29e);
        line-height: 1.45;
    }

    .signed-in a {
        color: var(--game-accent-primary, #c4b5fd);
        margin-left: 0.35rem;
    }
</style>
