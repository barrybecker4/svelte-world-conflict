<script lang="ts">
    import { Button } from 'shared-ui';

    type AiOutcome = 'accept' | 'decline' | 'counter';

    interface Props {
        aiOutcome: AiOutcome;
        aiOutcomeTargetName: string;
        error: string | null;
        onDismiss: () => void;
    }

    let { aiOutcome, aiOutcomeTargetName, error, onDismiss }: Props = $props();

    const message = $derived(
        aiOutcome === 'accept'
            ? `${aiOutcomeTargetName} accepted the deal.`
            : aiOutcome === 'decline'
              ? `${aiOutcomeTargetName} declined the proposal.`
              : `${aiOutcomeTargetName} sent a counter-proposal.`
    );
    const messageClass = $derived(aiOutcome === 'accept' ? 'text-green-400' : 'text-amber-400');
    const buttonLabel = $derived(
        aiOutcome === 'counter' ? (error ? 'Close' : 'View counter-proposal') : 'OK'
    );
</script>

<div class="deal-step">
    <p class="{messageClass} mb-4">{message}</p>
    {#if error}
        <p class="text-red-400 text-sm mb-2">{error}</p>
    {/if}
    <Button onclick={onDismiss}>{buttonLabel}</Button>
</div>
