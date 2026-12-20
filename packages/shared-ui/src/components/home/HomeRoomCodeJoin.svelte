<script lang="ts">
    import Button from '../ui/Button.svelte';
    import Spinner from '../ui/Spinner.svelte';
    import { parseRoomCode } from '../../utils/roomCode';

    interface Props {
        error?: string | null;
        loading?: boolean;
        loadingText?: string;
        buttonText?: string;
        onjoin?: (detail: { roomCode: string }) => void;
    }

    let {
        error = null,
        loading = false,
        loadingText = 'Looking up room…',
        buttonText = 'Find room',
        onjoin
    }: Props = $props();

    let raw = $state('');
    let localError = $state<string | null>(null);
    const displayError = $derived(error ?? localError);

    function handleJoin() {
        localError = null;
        const code = parseRoomCode(raw);
        if (!code) {
            localError = 'Enter a four-character room code using letters or numbers, excluding I, O, 0 and 1.';
            return;
        }
        onjoin?.({ roomCode: code });
    }

    function handleKeydown(event: KeyboardEvent) {
        if (event.key === 'Enter') {
            event.preventDefault();
            handleJoin();
        }
    }
</script>

<section class="room-code-join" data-testid="home-room-code-join">
    <div class="join-row">
        <input
            class="join-input"
            bind:value={raw}
            placeholder="Room code"
            aria-label="Room code"
            maxlength="4"
            inputmode="text"
            autocomplete="off"
            autocapitalize="characters"
            autocorrect="off"
            spellcheck="false"
            disabled={loading}
            onkeydown={handleKeydown}
            data-testid="room-code-input"
        />
        <Button variant="secondary" size="md" disabled={loading} onclick={handleJoin} data-testid="join-room-code-btn">
            {#if loading}
                <Spinner size="sm" />
            {/if}
            {loading ? 'Finding…' : buttonText}
        </Button>
    </div>
    {#if loading}
        <p class="status">{loadingText}</p>
    {/if}
    {#if displayError}
        <p class="error" role="alert">{displayError}</p>
    {/if}
</section>

<style>
    .room-code-join {
        margin-top: 0.75rem;
    }

    .join-row {
        display: flex;
        gap: 0.5rem;
        align-items: stretch;
    }

    .join-input {
        flex: 1;
        min-width: 0;
        padding: 0.65rem 0.85rem;
        border-radius: 8px;
        border: 1px solid var(--border-medium);
        background: rgba(15, 23, 42, 0.65);
        color: var(--text-primary);
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 1.05rem;
        letter-spacing: 0.2em;
        text-transform: uppercase;
    }

    .join-input:focus-visible {
        outline: 2px solid var(--game-accent);
        outline-offset: 1px;
    }

    .status {
        margin: 0.45rem 0 0;
        font-size: 0.8rem;
        color: var(--text-tertiary);
    }

    .error {
        margin: 0.45rem 0 0;
        font-size: 0.85rem;
        color: var(--text-error, #f87171);
    }
</style>
