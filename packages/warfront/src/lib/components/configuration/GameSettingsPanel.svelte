<script lang="ts">
    import { WARFRONT_CONSTANTS } from '$lib/game/constants/gameConstants';
    import type { ScorchedEarthFade } from '$lib/game/entities/gameTypes';
    import { ARENAS, ARENA_IDS, type ArenaId } from '$lib/game/maps/arenaDefs';

    interface Props {
        arenaId: ArenaId;
        fogOfWar: boolean;
        gameSpeed: number;
        unitCap: number;
        scorchedEarthFade: ScorchedEarthFade;
        /** Active lobby slots (Set/AI/Open) — used to warn when arena maxPlayers is too low. */
        playerCount?: number;
        onArenaChange: (v: ArenaId) => void;
        onFogOfWarChange: (v: boolean) => void;
        onGameSpeedChange: (v: number) => void;
        onUnitCapChange: (v: number) => void;
        onScorchedEarthFadeChange: (v: ScorchedEarthFade) => void;
    }

    let {
        arenaId,
        fogOfWar,
        gameSpeed,
        unitCap,
        scorchedEarthFade,
        playerCount = 2,
        onArenaChange,
        onFogOfWarChange,
        onGameSpeedChange,
        onUnitCapChange,
        onScorchedEarthFadeChange
    }: Props = $props();

    const cfg = WARFRONT_CONSTANTS.CONFIG;
    const arena = $derived(ARENAS[arenaId]);
    const arenaTooSmall = $derived(playerCount > arena.maxPlayers);

    const fadeLabels: Record<ScorchedEarthFade, string> = {
        '1m': '1 minute',
        '5m': '5 minutes',
        never: 'Never'
    };
</script>

<div class="settings-panel">
    <div class="arena-picker">
        <span class="picker-label">Arena</span>
        <div class="arena-options">
            {#each ARENA_IDS as id (id)}
                {@const def = ARENAS[id]}
                {@const overcrowded = playerCount > def.maxPlayers}
                <button
                    class="arena-btn"
                    class:selected={arenaId === id}
                    class:overcrowded
                    onclick={() => onArenaChange(id)}
                    data-testid="arena-{id}"
                    title="{def.name}: {def.minPlayers}–{def.maxPlayers} players"
                >
                    {def.name}
                    <span class="arena-cap">{def.maxPlayers}p</span>
                </button>
            {/each}
        </div>
        <p class="arena-description">{arena.description}</p>
        {#if arenaTooSmall}
            <p class="arena-warning" data-testid="arena-capacity-warning">
                {arena.name} supports up to {arena.maxPlayers} players; you have {playerCount} slots. The match
                will start on Cinderfields instead — pick a larger arena or remove slots.
            </p>
        {/if}
    </div>

    <div class="setting-row">
        <label for="game-speed">Game speed</label>
        <input
            id="game-speed"
            type="range"
            min={cfg.GAME_SPEED.min}
            max={cfg.GAME_SPEED.max}
            step={cfg.GAME_SPEED.step}
            value={gameSpeed}
            oninput={e => onGameSpeedChange(Number((e.target as HTMLInputElement).value))}
            data-testid="game-speed-slider"
        />
        <span class="value">{gameSpeed}x</span>
    </div>

    <div class="setting-row">
        <label for="unit-cap">Unit cap</label>
        <input
            id="unit-cap"
            type="range"
            min={cfg.UNIT_CAP.min}
            max={cfg.UNIT_CAP.max}
            step={cfg.UNIT_CAP.step}
            value={unitCap}
            oninput={e => onUnitCapChange(Number((e.target as HTMLInputElement).value))}
            data-testid="unit-cap-slider"
        />
        <span class="value">{unitCap}</span>
    </div>

    <label class="setting-checkbox" title="Hide enemy units and buildings outside your vision range.">
        <input
            type="checkbox"
            checked={fogOfWar}
            onchange={e => onFogOfWarChange((e.target as HTMLInputElement).checked)}
            data-testid="fog-of-war-checkbox"
        />
        Fog of war
    </label>

    <div class="setting-row">
        <label for="scorched-earth-fade" title="How long explosion scorch marks linger on the battlefield.">
            Scorch fade
        </label>
        <select
            id="scorched-earth-fade"
            class="setting-select"
            value={scorchedEarthFade}
            onchange={e => onScorchedEarthFadeChange((e.currentTarget.value as ScorchedEarthFade))}
            data-testid="scorched-earth-fade-select"
        >
            {#each cfg.SCORCHED_EARTH_FADE.options as option (option)}
                <option value={option}>{fadeLabels[option]}</option>
            {/each}
        </select>
        <span></span>
    </div>
</div>

<style>
    .settings-panel {
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
    }
    .arena-picker {
        display: flex;
        flex-direction: column;
        gap: 0.4rem;
    }
    .picker-label {
        font-size: 0.85rem;
        color: var(--text-secondary);
    }
    .arena-options {
        display: flex;
        gap: 0.4rem;
        flex-wrap: wrap;
    }
    .arena-btn {
        padding: 0.4rem 0.85rem;
        min-height: 36px;
        border-radius: 8px;
        border: 1px solid #33415c;
        background: #121a2e;
        color: var(--text-secondary);
        font-size: 0.85rem;
        cursor: pointer;
    }
    .arena-btn:hover {
        background: #1c2947;
    }
    .arena-btn:focus-visible {
        outline: 2px solid var(--game-accent);
        outline-offset: 1px;
    }
    .arena-btn.selected {
        border-color: var(--game-accent);
        color: var(--game-accent);
        background: rgba(56, 189, 248, 0.08);
    }
    .arena-btn.overcrowded {
        opacity: 0.55;
    }
    .arena-btn.selected.overcrowded {
        border-color: #f59e0b;
        color: #fbbf24;
    }
    .arena-cap {
        margin-left: 0.35rem;
        font-size: 0.7rem;
        opacity: 0.7;
        font-variant-numeric: tabular-nums;
    }
    .arena-description {
        margin: 0;
        font-size: 0.75rem;
        color: var(--text-secondary);
        opacity: 0.8;
    }
    .arena-warning {
        margin: 0;
        font-size: 0.75rem;
        color: #fbbf24;
    }
    .setting-row {
        display: grid;
        grid-template-columns: 6.5rem 1fr 3.5rem;
        align-items: center;
        gap: 0.5rem;
        font-size: 0.85rem;
        color: var(--text-secondary);
    }
    .setting-checkbox {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        font-size: 0.85rem;
        color: var(--text-secondary);
        cursor: pointer;
    }
    .setting-checkbox input {
        accent-color: var(--game-accent);
    }
    .setting-select {
        width: 100%;
        padding: 0.35rem 0.5rem;
        min-height: 36px;
        border-radius: 8px;
        border: 1px solid #33415c;
        background: #121a2e;
        color: var(--text-secondary);
        font-size: 0.85rem;
        cursor: pointer;
    }
    .setting-select:hover {
        background: #1c2947;
    }
    .setting-select:focus-visible {
        outline: 2px solid var(--game-accent);
        outline-offset: 1px;
    }
    input[type='range'] {
        accent-color: var(--game-accent);
    }
    span.value {
        text-align: right;
        color: var(--game-accent);
        font-variant-numeric: tabular-nums;
    }
</style>
