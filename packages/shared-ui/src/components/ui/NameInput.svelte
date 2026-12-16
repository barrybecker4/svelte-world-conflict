<script lang="ts">
    import { onMount } from 'svelte';
    import Button from './Button.svelte';
    import BackToGamesLink from './BackToGamesLink.svelte';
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
        /** When true, shows a reciprocal link to the multiplayer games hub. */
        showBackToGames?: boolean;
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
        showBackToGames = false,
        onsubmit
    }: Props = $props();

    const getInitialName = (() => {
        const name = initialName;
        return () => name;
    })();
    let playerName = $state(value !== undefined ? value : getInitialName());

    let inputElement: HTMLInputElement;
    // SSR markup is clickable before client handlers attach; e2e waits on this.
    let hydrated = $state(false);

    onMount(() => {
        hydrated = true;
    });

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

    let localError = $state<string | null>(null);
    const displayError = $derived(error ?? localError);

    /**
     * Read the field itself, not only bound state: autofill, password managers and some
     * IMEs/automation set the value without an `input` event, which left the first click dead.
     * Use type="button" (not submit) so a pre-hydration click cannot native-GET navigate away.
     */
    function handleSubmit(event?: Event) {
        event?.preventDefault();
        if (loading) return;
        localError = null;
        if (inputElement) playerName = inputElement.value;
        if (!playerName.trim()) {
            localError = 'Enter a name to continue.';
            inputElement?.focus();
            return;
        }

        const trimmedName = playerName.trim();
        if (value !== undefined) {
            value = trimmedName;
        }
        onsubmit?.({ name: trimmedName });
    }
</script>

<div class="name-input-container" data-testid="name-input" data-hydrated={hydrated ? 'true' : 'false'}>
    {#if showBackToGames}
        <div class="name-input-back">
            <BackToGamesLink />
        </div>
    {/if}
    {#if title}
        <h2>{title}</h2>
    {/if}

    <form action="#" onsubmit={handleSubmit} novalidate>
        <input
            type="text"
            bind:this={inputElement}
            bind:value={playerName}
            onchange={() => (playerName = inputElement.value)}
            {placeholder}
            {maxlength}
            disabled={loading}
            class="name-input"
            aria-label={placeholder}
            autocomplete="nickname"
            data-testid="player-name-input"
        />

        <Button
            type="button"
            variant="primary"
            size="lg"
            disabled={loading}
            {loading}
            data-testid="player-name-submit"
            customClass="submit-button"
            onclick={() => handleSubmit()}
        >
            {buttonText}
        </Button>
    </form>

    {#if displayError}
        <p class="error" role="alert">{displayError}</p>
    {/if}
</div>

<style>
    .name-input-container {
        position: relative;
        text-align: center;
        max-width: 400px;
        margin: 0 auto;
    }

    .name-input-back {
        margin-bottom: 1rem;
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
