<script lang="ts">
    import { TANK_BATTLE_CONSTANTS } from '#lib/game/constants/gameConstants.js';

    interface Props {
        bulletDamage: number;
        tankSpeed: number;
        bulletSpeed: number;
        enableRenderInterpolation: boolean;
        onBulletDamageChange: (v: number) => void;
        onTankSpeedChange: (v: number) => void;
        onBulletSpeedChange: (v: number) => void;
        onEnableRenderInterpolationChange: (v: boolean) => void;
    }

    let {
        bulletDamage,
        tankSpeed,
        bulletSpeed,
        enableRenderInterpolation,
        onBulletDamageChange,
        onTankSpeedChange,
        onBulletSpeedChange,
        onEnableRenderInterpolationChange
    }: Props = $props();

    const dmg = TANK_BATTLE_CONSTANTS.GAMEPLAY_SETTINGS.BULLET_DAMAGE;
    const spd = TANK_BATTLE_CONSTANTS.GAMEPLAY_SETTINGS.TANK_SPEED;
    const bspd = TANK_BATTLE_CONSTANTS.GAMEPLAY_SETTINGS.BULLET_SPEED;

    const DAMAGE_LABELS = [
        { value: dmg.min, label: 'Small', pos: 'start' as const },
        { value: Math.round((dmg.min + dmg.max) / 2), label: 'Medium', pos: 'mid' as const },
        { value: dmg.max, label: 'Large', pos: 'end' as const }
    ];

    const TANK_SPEED_LABELS = [
        { value: spd.min, label: 'Slow', pos: 'start' as const },
        { value: spd.max, label: 'Fast', pos: 'end' as const }
    ];

    const bulletSpeedMid = Math.round((bspd.min + bspd.max) / 2 / bspd.step) * bspd.step;
    const BULLET_SPEED_LABELS = [
        { value: bspd.min, label: 'Slow', pos: 'start' as const },
        { value: bulletSpeedMid, label: 'Medium', pos: 'mid' as const },
        { value: bspd.max, label: 'Fast', pos: 'end' as const }
    ];

    function labelPos(value: number, min: number, max: number): string {
        return `${((value - min) / (max - min)) * 100}%`;
    }
</script>

<div class="settings-panel">
    <div class="setting-row">
        <label class="setting-label-group" for="damage-slider">
            <span class="setting-label">Damage</span>
            <span class="setting-value">{bulletDamage}</span>
        </label>
        <div class="setting-slider-group">
            <input
                type="range"
                id="damage-slider"
                min={dmg.min}
                max={dmg.max}
                step={dmg.step}
                value={bulletDamage}
                oninput={e => onBulletDamageChange(Number((e.target as HTMLInputElement).value))}
                class="game-slider"
                aria-label="Bullet damage"
                data-testid="damage-slider"
            />
            <div class="tick-labels">
                {#each DAMAGE_LABELS as tick (tick.value)}
                    <span
                        class="tick tick-{tick.pos}"
                        class:active={bulletDamage === tick.value}
                        style="left: {labelPos(tick.value, dmg.min, dmg.max)}">{tick.label}</span
                    >
                {/each}
            </div>
        </div>
    </div>

    <div class="setting-row">
        <label class="setting-label-group" for="tank-speed-slider">
            <span class="setting-label">Tank Speed</span>
            <span class="setting-value">{tankSpeed}</span>
        </label>
        <div class="setting-slider-group">
            <input
                type="range"
                id="tank-speed-slider"
                min={spd.min}
                max={spd.max}
                step={spd.step}
                value={tankSpeed}
                oninput={e => onTankSpeedChange(Number((e.target as HTMLInputElement).value))}
                class="game-slider"
                aria-label="Tank speed"
                data-testid="tank-speed-slider"
            />
            <div class="tick-labels">
                {#each TANK_SPEED_LABELS as tick (tick.value)}
                    <span
                        class="tick tick-{tick.pos}"
                        class:active={tankSpeed === tick.value}
                        style="left: {labelPos(tick.value, spd.min, spd.max)}">{tick.label}</span
                    >
                {/each}
            </div>
        </div>
    </div>

    <div class="setting-row">
        <label class="setting-label-group" for="bullet-speed-slider">
            <span class="setting-label">Bullet Speed</span>
            <span class="setting-value">{bulletSpeed}</span>
        </label>
        <div class="setting-slider-group">
            <input
                type="range"
                id="bullet-speed-slider"
                min={bspd.min}
                max={bspd.max}
                step={bspd.step}
                value={bulletSpeed}
                oninput={e => onBulletSpeedChange(Number((e.target as HTMLInputElement).value))}
                class="game-slider"
                aria-label="Bullet speed"
                data-testid="bullet-speed-slider"
            />
            <div class="tick-labels">
                {#each BULLET_SPEED_LABELS as tick (tick.value)}
                    <span
                        class="tick tick-{tick.pos}"
                        class:active={bulletSpeed === tick.value}
                        style="left: {labelPos(tick.value, bspd.min, bspd.max)}">{tick.label}</span
                    >
                {/each}
            </div>
        </div>
    </div>

    <label
        class="setting-checkbox"
        title="Smooth tank and bullet positions between server ticks. Disable to compare raw tick-step rendering."
    >
        <input
            type="checkbox"
            checked={enableRenderInterpolation}
            onchange={e => onEnableRenderInterpolationChange((e.target as HTMLInputElement).checked)}
            data-testid="render-interpolation-checkbox"
        />
        Smooth movement (interpolation)
    </label>
</div>

<style>
    .settings-panel {
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
    }

    .setting-row {
        display: flex;
        align-items: center;
        gap: 0.75rem;
    }

    .setting-label-group {
        display: flex;
        justify-content: space-between;
        align-items: center;
        width: 8rem;
        flex-shrink: 0;
        gap: 0.4rem;
    }

    .setting-label {
        font-size: 0.85rem;
        color: var(--text-secondary);
    }

    .setting-value {
        font-size: 0.85rem;
        font-variant-numeric: tabular-nums;
        color: var(--game-accent);
        min-width: 2rem;
        text-align: right;
    }

    .setting-slider-group {
        flex: 1;
        display: flex;
        flex-direction: column;
        gap: 0.2rem;
    }

    .game-slider {
        width: 100%;
        cursor: pointer;
        accent-color: var(--game-accent);
        height: 4px;
    }

    .tick-labels {
        position: relative;
        height: 1rem;
    }

    .tick {
        position: absolute;
        transform: translateX(-50%);
        font-size: 0.7rem;
        color: var(--text-secondary);
        white-space: nowrap;
        transition: color 0.15s;
    }

    .tick-start {
        transform: translateX(0);
    }

    .tick-end {
        transform: translateX(-100%);
    }

    .tick.active {
        color: var(--game-accent);
        font-weight: 600;
    }

    .setting-checkbox {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        font-size: 0.85rem;
        color: var(--text-secondary);
        cursor: pointer;
        margin-top: 0.25rem;
    }

    .setting-checkbox input {
        accent-color: var(--game-accent);
        cursor: pointer;
    }
</style>
