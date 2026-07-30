<script lang="ts">
    import { WARFRONT_CONSTANTS } from '$lib/game/constants/gameConstants';
    import type { MatchMode, ScorchedEarthFade } from '$lib/game/entities/gameTypes';
    import { ARENAS, type ArenaId } from '$lib/game/maps/arenaDefs';
    import ArenaPicker from './ArenaPicker.svelte';

    interface Props {
        arenaId: ArenaId;
        fogOfWar: boolean;
        gameSpeed: number;
        unitCap: number;
        scorchedEarthFade: ScorchedEarthFade;
        matchMode: MatchMode;
        /** Active lobby slots (Set/AI/Open) — used to warn when arena maxPlayers is too low. */
        playerCount?: number;
        onArenaChange: (v: ArenaId) => void;
        onFogOfWarChange: (v: boolean) => void;
        onGameSpeedChange: (v: number) => void;
        onUnitCapChange: (v: number) => void;
        onScorchedEarthFadeChange: (v: ScorchedEarthFade) => void;
        onMatchModeChange: (v: MatchMode) => void;
    }

    let {
        arenaId,
        fogOfWar,
        gameSpeed,
        unitCap,
        scorchedEarthFade,
        matchMode,
        playerCount = 2,
        onArenaChange,
        onFogOfWarChange,
        onGameSpeedChange,
        onUnitCapChange,
        onScorchedEarthFadeChange,
        onMatchModeChange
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
    <div class="arena-section">
        <ArenaPicker {arenaId} {playerCount} {onArenaChange} />
        <p class="arena-description">{arena.description}</p>
        {#if arenaTooSmall}
            <p class="arena-warning" data-testid="arena-capacity-warning">
                {arena.name} supports up to {arena.maxPlayers} players; you have {playerCount} slots. The match
                will start on Cinderfields instead — pick a larger arena or remove slots.
            </p>
        {/if}
    </div>

    <div class="setting-row">
        <label for="match-mode">Match type</label>
        <select
            id="match-mode"
            class="setting-select"
            value={matchMode}
            onchange={e => onMatchModeChange(e.currentTarget.value as MatchMode)}
            data-testid="match-mode-select"
        >
            <option value="ffa">Free-for-all</option>
            <option value="teams">Teams</option>
        </select>
        <span></span>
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
    .arena-section {
        display: flex;
        flex-direction: column;
        gap: 0.4rem;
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
