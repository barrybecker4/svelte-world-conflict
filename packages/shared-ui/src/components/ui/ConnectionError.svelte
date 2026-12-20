<script lang="ts">
    import { isLocalDevelopment } from 'multiplayer-framework/shared';
    import { resolveConnectionErrorInstructions } from '../../utils/connectionErrorInstructions';

    interface Props {
        errorMessage: string;
        /** When omitted, local hosts get a default npm hint; production shows none. Pass `''` to hide. */
        instructions?: string;
        retryLabel?: string;
    }

    let { errorMessage, instructions, retryLabel = 'Retry Connection' }: Props = $props();

    const resolvedInstructions = $derived(resolveConnectionErrorInstructions(instructions, isLocalDevelopment()));

    function handleRetry() {
        window.location.reload();
    }
</script>

<div class="connection-error">
    <h2>Connection Failed</h2>
    <p>{errorMessage}</p>
    {#if resolvedInstructions}
        <div class="error-instructions">
            {#each resolvedInstructions.split('\n').filter(line => line.trim()) as line}
                {#if line.trim().startsWith('npm ') || line.trim().startsWith('yarn ') || line
                        .trim()
                        .startsWith('pnpm ')}
                    <code>{line.trim()}</code>
                {:else}
                    <p>{line.trim()}</p>
                {/if}
            {/each}
        </div>
    {/if}
    <button onclick={handleRetry}>{retryLabel}</button>
</div>

<style>
    .connection-error {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        height: 100%;
        color: #e5e7eb;
        text-align: center;
        padding: 2rem;
    }

    h2 {
        color: var(--color-error);
        font-size: 1.75rem;
        margin-bottom: 1rem;
    }

    p {
        color: #9ca3af;
        margin: 0.5rem 0;
    }

    .error-instructions {
        background: rgba(255, 255, 255, 0.05);
        border: 1px solid var(--border-medium);
        border-radius: 8px;
        padding: 1.5rem;
        margin: 1.5rem 0;
    }

    code {
        display: block;
        background: var(--bg-lobby-card);
        padding: 0.75rem 1rem;
        border-radius: 4px;
        font-family: monospace;
        color: var(--game-accent-soft);
        margin: 0.75rem 0;
    }

    button {
        padding: 0.75rem 2rem;
        background: linear-gradient(135deg, var(--game-accent-strong), var(--game-accent));
        border: none;
        border-radius: 8px;
        color: white;
        font-weight: 600;
        cursor: pointer;
        margin-top: 1rem;
    }

    button:hover {
        background: linear-gradient(135deg, var(--game-accent-strong), var(--game-accent));
    }
</style>
