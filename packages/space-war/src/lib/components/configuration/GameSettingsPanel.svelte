<script lang="ts">
    import { SPACE_WAR_CONSTANTS } from '$lib/game/constants/gameConstants';

    interface Props {
        planetCount: number;
        gravityMultiplier: number;
        phaserRange: number;
        respawnDelaySec: number;
        matchMinutes: number;
        onPlanetCountChange: (v: number) => void;
        onGravityMultiplierChange: (v: number) => void;
        onPhaserRangeChange: (v: number) => void;
        onRespawnDelayChange: (v: number) => void;
        onMatchMinutesChange: (v: number) => void;
    }

    let {
        planetCount,
        gravityMultiplier,
        phaserRange,
        respawnDelaySec,
        matchMinutes,
        onPlanetCountChange,
        onGravityMultiplierChange,
        onPhaserRangeChange,
        onRespawnDelayChange,
        onMatchMinutesChange
    }: Props = $props();

    const cfg = SPACE_WAR_CONSTANTS.CONFIG;
</script>

<div class="settings-panel">
    <div class="setting-row">
        <label for="planet-count">Planets</label>
        <input
            id="planet-count"
            type="range"
            min={cfg.PLANET_COUNT.min}
            max={cfg.PLANET_COUNT.max}
            step={cfg.PLANET_COUNT.step}
            value={planetCount}
            oninput={(e) => onPlanetCountChange(Number((e.target as HTMLInputElement).value))}
            data-testid="planet-count-slider"
        />
        <span>{planetCount}</span>
    </div>
    <div class="setting-row">
        <label for="gravity">Gravity</label>
        <input
            id="gravity"
            type="range"
            min={cfg.GRAVITY_MULTIPLIER.min}
            max={cfg.GRAVITY_MULTIPLIER.max}
            step={cfg.GRAVITY_MULTIPLIER.step}
            value={gravityMultiplier}
            oninput={(e) => onGravityMultiplierChange(Number((e.target as HTMLInputElement).value))}
            data-testid="gravity-slider"
        />
        <span>{gravityMultiplier}x</span>
    </div>
    <div class="setting-row">
        <label for="phaser-range">Phaser range</label>
        <input
            id="phaser-range"
            type="range"
            min={cfg.PHASER_RANGE.min}
            max={cfg.PHASER_RANGE.max}
            step={cfg.PHASER_RANGE.step}
            value={phaserRange}
            oninput={(e) => onPhaserRangeChange(Number((e.target as HTMLInputElement).value))}
            data-testid="phaser-range-slider"
        />
        <span>{phaserRange}px</span>
    </div>
    <div class="setting-row">
        <label for="respawn">Respawn delay</label>
        <input
            id="respawn"
            type="range"
            min={cfg.RESPAWN_DELAY_SEC.min}
            max={cfg.RESPAWN_DELAY_SEC.max}
            step={cfg.RESPAWN_DELAY_SEC.step}
            value={respawnDelaySec}
            oninput={(e) => onRespawnDelayChange(Number((e.target as HTMLInputElement).value))}
            data-testid="respawn-slider"
        />
        <span>{respawnDelaySec}s</span>
    </div>
    <div class="setting-row">
        <label for="match-time">Match time</label>
        <input
            id="match-time"
            type="range"
            min={cfg.MATCH_MINUTES.min}
            max={cfg.MATCH_MINUTES.max}
            step={cfg.MATCH_MINUTES.step}
            value={matchMinutes}
            oninput={(e) => onMatchMinutesChange(Number((e.target as HTMLInputElement).value))}
            data-testid="match-time-slider"
        />
        <span>{matchMinutes} min</span>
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
        grid-template-columns: 7rem 1fr 3rem;
        align-items: center;
        gap: 0.5rem;
        font-size: 0.85rem;
        color: var(--text-secondary);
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
