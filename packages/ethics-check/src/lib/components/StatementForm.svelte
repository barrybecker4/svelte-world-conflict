<script lang="ts">
    import ActionButton from './ActionButton.svelte';

    interface Props {
        label: string;
        submitLabel: string;
        /** Label while nothing is written. Leave it out when the text is required. */
        skipLabel?: string;
        busy: boolean;
        onSubmit: (text: string) => void;
        /** Set when a tap opened this form: it takes focus and can be closed again. */
        onBack?: () => void;
    }

    let { label, submitLabel, skipLabel, busy, onSubmit, onBack }: Props = $props();

    let text = $state('');
    const empty = $derived(!text.trim());

    function focusIfOpened(node: HTMLTextAreaElement) {
        if (onBack) node.focus();
    }
</script>

<div class="form">
    <label>
        {label}
        <textarea bind:value={text} rows="3" maxlength="500" {@attach focusIfOpened}></textarea>
    </label>
    <div class="row">
        <ActionButton disabled={busy || (empty && !skipLabel)} onclick={() => onSubmit(text)}>
            {empty && skipLabel ? skipLabel : submitLabel}
        </ActionButton>
        {#if onBack}
            <ActionButton quiet disabled={busy} onclick={onBack}>Back</ActionButton>
        {/if}
    </div>
</div>

<style>
    .form,
    label {
        display: flex;
        flex-direction: column;
        gap: 0.6rem;
    }
    label {
        font-size: 1.05rem;
        font-weight: 700;
        color: #fef3c7;
    }
    textarea {
        width: 100%;
        box-sizing: border-box;
        padding: 0.6rem 0.75rem;
        background: #09090b;
        border: 1px solid #71717a;
        border-radius: 10px;
        color: #fafafa;
        font: inherit;
        font-size: 1rem;
        font-weight: 400;
        line-height: 1.4;
        resize: vertical;
    }
    .row {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
    }
</style>
