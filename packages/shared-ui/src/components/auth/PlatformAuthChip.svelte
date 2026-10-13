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

</script>

{#if !user?.emailVerified}
    <div class="platform-auth-chip" data-testid="platform-auth-chip">
        <p class="guest-hint">
            Optional free account — keep your display name across games. Guests can always play.
        </p>
        <Button variant="secondary" onclick={() => (window.location.href = signInUrl)}>
            Create free account / Sign in
        </Button>
    </div>
{/if}

<style>
    .platform-auth-chip {
        max-width: 42rem;
        margin: 0 auto 1.5rem;
        padding: 0 1rem;
        text-align: center;
    }

    .guest-hint {
        margin: 0 0 0.75rem;
        font-size: 0.85rem;
        color: var(--color-text-muted, #a8a29e);
        line-height: 1.45;
    }
</style>
