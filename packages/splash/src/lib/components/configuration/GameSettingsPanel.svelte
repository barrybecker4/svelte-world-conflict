<script lang="ts">
    import {
        RENDER_METHOD_OPTIONS,
        SPLASH_CONSTANTS,
        type RenderMethod
    } from '#lib/game/constants/gameConstants.js';

    interface Props {
        matchMinutes: number;
        renderMethod: RenderMethod;
        powerRegenPerSec: number;
        spawnSpeed: number;
        viscosity: number;
        maxParticles: number;
        gridN: number;
        onMatchMinutesChange: (v: number) => void;
        onRenderMethodChange: (v: RenderMethod) => void;
        onPowerRegenPerSecChange: (v: number) => void;
        onSpawnSpeedChange: (v: number) => void;
        onViscosityChange: (v: number) => void;
        onMaxParticlesChange: (v: number) => void;
        onGridNChange: (v: number) => void;
    }

    let {
        matchMinutes,
        renderMethod,
        powerRegenPerSec,
        spawnSpeed,
        viscosity,
        maxParticles,
        gridN,
        onMatchMinutesChange,
        onRenderMethodChange,
        onPowerRegenPerSecChange,
        onSpawnSpeedChange,
        onViscosityChange,
        onMaxParticlesChange,
        onGridNChange
    }: Props = $props();

    const cfg = SPLASH_CONSTANTS.CONFIG.MATCH_MINUTES;
    const powerCfg = SPLASH_CONSTANTS.CONFIG.POWER_REGEN_PER_SEC;
    const speedCfg = SPLASH_CONSTANTS.CONFIG.SPAWN_SPEED;
    const viscCfg = SPLASH_CONSTANTS.CONFIG.VISCOSITY;
    const particlesCfg = SPLASH_CONSTANTS.CONFIG.MAX_PARTICLES;
    const gridCfg = SPLASH_CONSTANTS.CONFIG.GRID_N;
</script>

<div class="settings-panel">
    <div class="setting-row">
        <label for="match-time">Match time</label>
        <input
            id="match-time"
            type="range"
            min={cfg.min}
            max={cfg.max}
            step={cfg.step}
            value={matchMinutes}
            oninput={e => onMatchMinutesChange(Number((e.target as HTMLInputElement).value))}
            data-testid="match-time-slider"
        />
        <span>{matchMinutes} min</span>
    </div>
    <div class="setting-row">
        <label for="render-method">Render method</label>
        <select
            id="render-method"
            class="setting-select"
            value={renderMethod}
            onchange={e => onRenderMethodChange(e.currentTarget.value as RenderMethod)}
            data-testid="render-method-select"
        >
            {#each RENDER_METHOD_OPTIONS as option (option.id)}
                <option value={option.id}>{option.label}</option>
            {/each}
        </select>
        <span></span>
    </div>
    <div class="setting-row">
        <label for="power-regen">Power regeneration</label>
        <input
            id="power-regen"
            type="range"
            min={powerCfg.min}
            max={powerCfg.max}
            step={powerCfg.step}
            value={powerRegenPerSec}
            oninput={e => onPowerRegenPerSecChange(Number((e.target as HTMLInputElement).value))}
            data-testid="power-regen-slider"
        />
        <span>{powerRegenPerSec}/s</span>
    </div>
    <div class="setting-row">
        <label for="stream-speed">Stream speed</label>
        <input
            id="stream-speed"
            type="range"
            min={speedCfg.min}
            max={speedCfg.max}
            step={speedCfg.step}
            value={spawnSpeed}
            oninput={e => onSpawnSpeedChange(Number((e.target as HTMLInputElement).value))}
            data-testid="stream-speed-slider"
        />
        <span>{spawnSpeed.toFixed(2)}</span>
    </div>
    <div class="setting-row">
        <label for="viscosity">Viscosity</label>
        <input
            id="viscosity"
            type="range"
            min={viscCfg.min}
            max={viscCfg.max}
            step={viscCfg.step}
            value={viscosity}
            oninput={e => onViscosityChange(Number((e.target as HTMLInputElement).value))}
            data-testid="viscosity-slider"
        />
        <span>{viscosity.toFixed(2)}</span>
    </div>
    <div class="setting-row">
        <label for="max-particles">Max particles</label>
        <input
            id="max-particles"
            type="range"
            min={particlesCfg.min}
            max={particlesCfg.max}
            step={particlesCfg.step}
            value={maxParticles}
            oninput={e => onMaxParticlesChange(Number((e.target as HTMLInputElement).value))}
            data-testid="max-particles-slider"
        />
        <span>{maxParticles}</span>
    </div>
    <div class="setting-row">
        <label for="grid-resolution">Grid resolution</label>
        <input
            id="grid-resolution"
            type="range"
            min={gridCfg.min}
            max={gridCfg.max}
            step={gridCfg.step}
            value={gridN}
            oninput={e => onGridNChange(Number((e.target as HTMLInputElement).value))}
            data-testid="grid-resolution-slider"
        />
        <span>{gridN}×{gridN}</span>
    </div>
</div>

<style>
    .settings-panel {
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
    }
    .setting-row {
        display: grid;
        grid-template-columns: 7.5rem 1fr 4.5rem;
        align-items: center;
        gap: 0.5rem;
        font-size: 0.85rem;
        color: var(--text-secondary);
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
    span {
        text-align: right;
        color: var(--game-accent);
        font-variant-numeric: tabular-nums;
    }
</style>
