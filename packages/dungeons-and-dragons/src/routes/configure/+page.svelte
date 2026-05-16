<script lang="ts">
    import { goto } from '$app/navigation';
    import { Button, Panel } from 'shared-ui';
    import { createClientStorage } from 'multiplayer-framework/shared';
    import { GameApiClient } from '$lib/GameApiClient';
    import { listScenarios, defaultScenarioId } from '$lib/game/scenarioBank';
    import { DEFAULT_MAX_PLAYERS, MAX_PLAYERS, MIN_PLAYERS } from '$lib/game/constants';

    const storage = createClientStorage({ prefix: 'dnd_' });

    const scenarios = listScenarios();

    let playerName = $state('');
    let maxPlayers = $state(DEFAULT_MAX_PLAYERS);
    let scenarioId = $state(defaultScenarioId);
    let creating = $state(false);
    let error = $state<string | null>(null);

    $effect(() => {
        const name = storage.loadPlayerName()?.trim();
        if (!name) {
            goto('/');
            return;
        }
        playerName = name;
    });

    function clampPlayers(n: number): number {
        return Math.min(MAX_PLAYERS, Math.max(MIN_PLAYERS, Math.trunc(n)));
    }

    async function createGame() {
        creating = true;
        error = null;
        const seats = clampPlayers(maxPlayers);
        maxPlayers = seats;
        try {
            const result = await GameApiClient.createGame({
                playerName,
                maxPlayers: seats,
                scenarioId
            });
            storage.saveGameCreator(result.gameId, {
                playerId: String(result.playerSlotIndex),
                playerSlotIndex: result.playerSlotIndex,
                playerName
            });
            await goto(`/game/${result.gameId}`);
        } catch (e) {
            error = e instanceof Error ? e.message : 'Failed to create game';
        } finally {
            creating = false;
        }
    }
</script>

<main class="configure-page">
    <header class="configure-header">
        <Button variant="ghost" onclick={() => goto('/')}>← Home</Button>
        <h1>New adventure</h1>
    </header>

    <Panel variant="dark" size="md" customClass="configure-panel">
        <p class="hint">Pick a scenario and how many adventurers can join your table (including you).</p>

        <label for="dnd-scenario">Scenario</label>
        <select id="dnd-scenario" bind:value={scenarioId}>
            {#each scenarios as s (s.id)}
                <option value={s.id}>{s.title}</option>
            {/each}
        </select>

        <label for="dnd-max-players">Player seats</label>
        <input
            id="dnd-max-players"
            type="number"
            bind:value={maxPlayers}
            min={MIN_PLAYERS}
            max={MAX_PLAYERS}
        />

        {#if error}
            <p class="err">{error}</p>
        {/if}

        <div class="actions">
            <Button variant="ghost" onclick={() => goto('/')}>Cancel</Button>
            <Button variant="primary" onclick={createGame} disabled={creating}>
                {creating ? 'Creating…' : 'Create game'}
            </Button>
        </div>
    </Panel>
</main>

<style>
    .configure-page {
        min-height: 100vh;
        padding: 1.25rem;
        max-width: 28rem;
        margin: 0 auto;
        color: #f5f5f4;
    }
    .configure-header {
        display: flex;
        align-items: center;
        gap: 0.75rem;
        margin-bottom: 1.25rem;
        flex-wrap: wrap;
    }
    .configure-header h1 {
        margin: 0;
        font-size: 1.35rem;
        color: #fde68a;
    }
    :global(.configure-panel) {
        display: flex;
        flex-direction: column;
        gap: 0.65rem;
    }
    .hint {
        margin: 0;
        font-size: 0.85rem;
        line-height: 1.45;
        color: #a8a29e;
    }
    label {
        font-size: 0.8rem;
        color: #a8a29e;
    }
    select,
    input[type='number'] {
        padding: 0.45rem 0.55rem;
        border-radius: 0.375rem;
        border: 1px solid #57534e;
        background: #292524;
        color: #fafaf9;
    }
    .err {
        margin: 0;
        font-size: 0.85rem;
        color: #f87171;
    }
    .actions {
        display: flex;
        justify-content: flex-end;
        gap: 0.5rem;
        flex-wrap: wrap;
        margin-top: 0.35rem;
    }
</style>
