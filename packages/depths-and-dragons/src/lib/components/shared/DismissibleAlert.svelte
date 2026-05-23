<script lang="ts">
    import { Button } from 'shared-ui';

    type AlertVariant = 'error' | 'warn' | 'info';

    let {
        message,
        variant = 'error',
        role = 'alert',
        onDismiss
    }: {
        message: string;
        variant?: AlertVariant;
        role?: 'alert' | 'status';
        onDismiss?: () => void;
    } = $props();
</script>

<p class="dismissible-alert dismissible-alert--{variant}" {role}>
    {message}
    {#if onDismiss}
        <Button variant="ghost" size="sm" onclick={onDismiss}>Dismiss</Button>
    {/if}
</p>

<style>
    .dismissible-alert {
        margin: 0;
        padding: 0.6rem 0.75rem;
        border-radius: 0.5rem;
        font-size: 0.85rem;
        line-height: 1.45;
    }
    .dismissible-alert--error {
        border: 1px solid #b91c1c;
        background: rgba(185, 28, 28, 0.15);
        color: #fecaca;
    }
    .dismissible-alert--warn {
        border: 1px solid #b45309;
        background: rgba(180, 83, 9, 0.15);
        color: #fcd34d;
    }
    .dismissible-alert--info {
        border: 1px solid #c2410c;
        background: rgba(194, 65, 12, 0.15);
        color: #fed7aa;
    }
</style>
