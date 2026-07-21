<script lang="ts">
    import Button from './Button.svelte';
    import { PLAYER_NAME_MAX_LENGTH } from 'multiplayer-framework/shared';

    interface Props {
        initialName?: string;
        value?: string;
        error?: string | null;
        loading?: boolean;
        autofocus?: boolean;
        placeholder?: string;
        maxlength?: number;
        title?: string;
        buttonText?: string;
        onsubmit?: (detail: { name: string }) => void;
    }

    let {
        initialName = '',
        value = $bindable(),
        error = null,
        loading = false,
        autofocus = false,
        placeholder = 'Your name',
        maxlength = PLAYER_NAME_MAX_LENGTH,
        title = 'Enter Your Name',
        buttonText = 'Continue',
        onsubmit
    }: Props = $props();

    const getInitialName = (() => {
        const name = initialName;
        return () => name;
    })();
    let playerName = $state(value !== undefined ? value : getInitialName());

    let inputElement: HTMLInputElement;

    $effect(() => {
        if (value !== undefined) {
            playerName = value;
        }
    });

    $effect(() => {
        if (value !== undefined) {
            value = playerName;
        }
    });

    $effect(() => {
        if (autofocus && inputElement) {
            inputElement.focus();
        }
    });

    function handleSubmit() {
        if (!playerName.trim()) return;

        const trimmedName = playerName.trim();
        if (value !== undefined) {
            value = trimmedName;
        }
        onsubmit?.({ name: trimmedName });
    }

    function handleKeydown(event: KeyboardEvent) {
        if (event.key === 'Enter') {
            handleSubmit();
        }
    }
</script>

<div class="name-input-container">
    {#if title}
        <h2>{title}</h2>
    {/if}

    <input
        type="text"
        bind:this={inputElement}
        bind:value={playerName}
        {placeholder}
        {maxlength}
        onkeydown={handleKeydown}
        disabled={loading}
        class="name-input"
        data-testid="player-name-input"
    />

    <Button
        variant="primary"
        size="lg"
        disabled={!playerName.trim() || loading}
        {loading}
        onclick={handleSubmit}
        data-testid="player-name-submit"
        customClass="submit-button"
    >
        {buttonText}
    </Button>

    {#if error}
        <p class="error">{error}</p>
    {/if}
</div>

<style>
    .name-input-container {
        text-align: center;
        max-width: 400px;
        margin: 0 auto;
    }

    h2 {
        font-size: 24px;
        color: var(--text-primary);
        margin: 0 0 16px;
    }

    .name-input {
        width: 100%;
        padding: 12px;
        margin: 10px 0;
        border: 2px solid var(--border-medium);
        border-radius: 6px;
        font-size: 16px;
        background: var(--border-medium);
        color: white;
        box-sizing: border-box;
        text-align: center;
    }

    .name-input:focus {
        border-color: #60a5fa;
        outline: none;
    }

    .name-input:disabled {
        opacity: 0.6;
        cursor: not-allowed;
    }

    .error {
        color: var(--color-error);
        margin-top: 10px;
        text-align: center;
        font-size: 14px;
    }
</style>
