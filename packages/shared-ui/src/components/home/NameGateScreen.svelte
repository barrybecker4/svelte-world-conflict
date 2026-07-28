<script lang="ts">
    import type { Snippet } from 'svelte';
    import Button from '../ui/Button.svelte';
    import BackToGamesLink from '../ui/BackToGamesLink.svelte';
    import { PLAYER_NAME_MAX_LENGTH } from 'multiplayer-framework/shared';

    interface Props {
        gameTitle: string;
        prompt?: string;
        playerName?: string;
        placeholder?: string;
        maxlength?: number;
        onsubmit: (name: string) => void;
        /** Optional footer (e.g. legal notices). */
        footer?: Snippet;
    }

    let {
        gameTitle,
        prompt = 'Enter your name to continue',
        playerName = $bindable(''),
        placeholder = 'Player name...',
        maxlength = PLAYER_NAME_MAX_LENGTH,
        onsubmit,
        footer
    }: Props = $props();
</script>

<div class="name-gate" data-testid="name-gate-screen">
    <div class="name-gate-back">
        <BackToGamesLink />
    </div>
    <h1>{gameTitle}</h1>
    <p>{prompt}</p>
    <form
        class="name-form"
        onsubmit={e => {
            e.preventDefault();
            const trimmed = playerName.trim();
            if (trimmed) onsubmit(trimmed);
        }}
    >
        <input
            type="text"
            name="name"
            {placeholder}
            bind:value={playerName}
            {maxlength}
            data-testid="player-name-input"
        />
        <Button variant="primary" type="submit" data-testid="player-name-submit">Continue</Button>
    </form>
    {#if footer}
        {@render footer()}
    {/if}
</div>

<style>
    .name-gate {
        position: relative;
        width: 100%;
        min-height: 100dvh;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 1rem;
        padding: 1rem;
        text-align: center;
        box-sizing: border-box;
    }

    .name-gate-back {
        position: absolute;
        top: 1rem;
        left: 1rem;
    }

    h1 {
        margin: 0;
        font-size: clamp(1.75rem, 4vw, 2.5rem);
        color: var(--text-primary, #f1f5f9);
    }

    p {
        margin: 0;
        color: var(--text-secondary, #94a3b8);
    }

    .name-form {
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
        width: min(320px, 100%);
    }

    .name-form input {
        width: 100%;
        padding: 12px;
        border: 2px solid var(--border-medium, #475569);
        border-radius: 6px;
        font-size: 16px;
        background: var(--border-medium, #334155);
        color: white;
        box-sizing: border-box;
        text-align: center;
    }

    .name-form input:focus {
        border-color: #60a5fa;
        outline: none;
    }
</style>
