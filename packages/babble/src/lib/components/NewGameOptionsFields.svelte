<script lang="ts">
    import {
        DEFAULT_PLAY_MODE,
        DEFAULT_TURN_SECONDS,
        MAX_PLAYERS,
        MAX_TURN_SECONDS,
        MIN_PLAYERS,
        MIN_TURN_SECONDS,
        type PlayMode
    } from '#lib/game/constants.js';

    interface Props {
        maxPlayers: number;
        playMode: PlayMode;
        hintsEnabled: boolean;
        /** null = unlimited */
        turnSeconds: number | null;
        layout?: 'stack' | 'row';
    }

    let {
        maxPlayers = $bindable(),
        playMode = $bindable(DEFAULT_PLAY_MODE),
        hintsEnabled = $bindable(false),
        turnSeconds = $bindable(DEFAULT_TURN_SECONDS),
        layout = 'stack'
    }: Props = $props();

    const turnSelectValue = $derived(
        turnSeconds == null ? 'unlimited' : String(Math.round(turnSeconds / 60))
    );

    function onMaxPlayersChange(value: number) {
        maxPlayers = value;
        if (value === 1) {
            playMode = 'async';
        }
    }

    function onTurnSelectChange(value: string) {
        if (value === 'unlimited') {
            turnSeconds = null;
            return;
        }
        const mins = Number(value);
        turnSeconds = Math.min(MAX_TURN_SECONDS, Math.max(MIN_TURN_SECONDS, mins * 60));
    }
</script>

<div class:row={layout === 'row'} class:stack={layout === 'stack'}>
    <label>
        Player seats
        <input
            type="number"
            min={MIN_PLAYERS}
            max={MAX_PLAYERS}
            value={maxPlayers}
            oninput={e => onMaxPlayersChange(Number(e.currentTarget.value))}
        />
    </label>
    <label>
        Play mode
        <select bind:value={playMode} disabled={maxPlayers === 1}>
            <option value="turn">Turns</option>
            <option value="async">All at once (async)</option>
        </select>
    </label>
    {#if playMode === 'turn'}
        <label>
            Turn timer
            <select
                value={turnSelectValue}
                onchange={e => onTurnSelectChange(e.currentTarget.value)}
            >
                <option value="unlimited">Unlimited</option>
                {#each [1, 2, 3, 5, 10] as m (m)}
                    <option value={String(m)}>{m} min</option>
                {/each}
            </select>
        </label>
    {/if}
    <label class="check">
        <input type="checkbox" bind:checked={hintsEnabled} />
        Show top-5 move hints
    </label>
</div>

<style>
    .stack {
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
    }

    .row {
        display: flex;
        flex-wrap: wrap;
        gap: 0.75rem;
        margin-bottom: 0.75rem;
        align-items: flex-end;
    }

    label {
        display: flex;
        flex-direction: column;
        gap: 0.35rem;
        font-size: 0.875rem;
    }

    label.check {
        flex-direction: row;
        align-items: center;
        gap: 0.5rem;
        padding-bottom: 0.35rem;
    }

    input,
    select {
        padding: 0.5rem 0.65rem;
        border-radius: 0.5rem;
        border: 1px solid #3f3f46;
        background: #09090b;
        color: #fafafa;
    }
</style>
