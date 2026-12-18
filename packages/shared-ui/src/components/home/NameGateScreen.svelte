<script lang="ts">
    import { onMount } from 'svelte';
    import type { Snippet } from 'svelte';
    import Button from '../ui/Button.svelte';
    import BackToGamesLink from '../ui/BackToGamesLink.svelte';
    import SourceCodeLink from '../ui/SourceCodeLink.svelte';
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

    let formEl = $state<HTMLFormElement | null>(null);
    let hydrated = $state(false);

    onMount(() => {
        hydrated = true;
    });

    function readName(): string {
        // Prefer DOM value so Playwright fill / lagged $bindable still submit.
        const input = formEl?.elements.namedItem('name');
        const raw =
            input && typeof input === 'object' && 'value' in input
                ? String((input as { value: unknown }).value)
                : playerName;
        return raw.trim();
    }

    function submitName() {
        const trimmed = readName();
        if (trimmed) onsubmit(trimmed);
    }
</script>

<div class="name-gate" data-testid="name-gate-screen" data-hydrated={hydrated ? 'true' : 'false'}>
    <div class="name-gate-back">
        <BackToGamesLink />
    </div>
    <h1>{gameTitle}</h1>
    <p>{prompt}</p>
    <!--
      Use type="button" (not submit) so a pre-hydration Playwright click cannot
      native-GET navigate to /?name=... and wipe the SPA state.
    -->
    <form
        class="name-form"
        bind:this={formEl}
        action="#"
        onsubmit={e => {
            e.preventDefault();
            submitName();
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
        <Button variant="primary" type="button" data-testid="player-name-submit" onclick={() => submitName()}>
            Continue
        </Button>
    </form>
    {#if footer}
        {@render footer()}
    {/if}
    <SourceCodeLink />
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
