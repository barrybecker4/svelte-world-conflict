<script lang="ts">
    import {
        SNAKE_CONSTANTS,
        type BoardPreset,
        type FoodKind,
        type HeadOnMode
    } from '#lib/game/constants/gameConstants.js';

    interface Props {
        boardPreset: BoardPreset;
        boardWidth: number;
        boardHeight: number;
        speed: number;
        snakeThickness: number;
        growthPerFood: number;
        turnAngleDegrees: number;
        foodCount: number;
        foodKind: FoodKind;
        wrapBoard: boolean;
        headOnMode: HeadOnMode;
        totalRounds: number;
        onBoardPresetChange: (v: BoardPreset) => void;
        onBoardWidthChange: (v: number) => void;
        onBoardHeightChange: (v: number) => void;
        onSpeedChange: (v: number) => void;
        onThicknessChange: (v: number) => void;
        onGrowthChange: (v: number) => void;
        onTurnAngleChange: (v: number) => void;
        onFoodCountChange: (v: number) => void;
        onFoodKindChange: (v: FoodKind) => void;
        onHeadOnChange: (v: HeadOnMode) => void;
        onRoundsChange: (v: number) => void;
    }

    let {
        boardPreset,
        boardWidth,
        boardHeight,
        speed,
        snakeThickness,
        growthPerFood,
        turnAngleDegrees,
        foodCount,
        foodKind,
        wrapBoard = $bindable(false),
        headOnMode,
        totalRounds,
        onBoardPresetChange,
        onBoardWidthChange,
        onBoardHeightChange,
        onSpeedChange,
        onThicknessChange,
        onGrowthChange,
        onTurnAngleChange,
        onFoodCountChange,
        onFoodKindChange,
        onHeadOnChange,
        onRoundsChange
    }: Props = $props();

    const s = SNAKE_CONSTANTS.SETTINGS;
    const custom = SNAKE_CONSTANTS.CUSTOM_BOARD;
</script>

<div class="settings-panel" data-testid="game-settings-panel">
    <div class="setting-row">
        <span class="setting-label">Board size</span>
        <div class="button-row">
            {#each ['small', 'medium', 'large', 'custom'] as preset (preset)}
                <button
                    type="button"
                    class="chip"
                    class:active={boardPreset === preset}
                    data-testid="board-preset-{preset}"
                    onclick={() => onBoardPresetChange(preset as BoardPreset)}>{preset}</button
                >
            {/each}
        </div>
    </div>

    {#if boardPreset === 'custom'}
        <div class="setting-row">
            <label class="setting-label-group" for="board-w">
                <span class="setting-label">Width</span>
                <span class="setting-value">{boardWidth}</span>
            </label>
            <input
                id="board-w"
                type="range"
                min={custom.width.min}
                max={custom.width.max}
                step="10"
                value={boardWidth}
                oninput={e => onBoardWidthChange(Number((e.target as HTMLInputElement).value))}
                class="game-slider"
            />
        </div>
        <div class="setting-row">
            <label class="setting-label-group" for="board-h">
                <span class="setting-label">Height</span>
                <span class="setting-value">{boardHeight}</span>
            </label>
            <input
                id="board-h"
                type="range"
                min={custom.height.min}
                max={custom.height.max}
                step="10"
                value={boardHeight}
                oninput={e => onBoardHeightChange(Number((e.target as HTMLInputElement).value))}
                class="game-slider"
            />
        </div>
    {/if}

    <div class="setting-row">
        <label class="setting-label-group" for="speed">
            <span class="setting-label">Speed</span>
            <span class="setting-value">{speed.toFixed(1)} widths/s</span>
        </label>
        <input
            id="speed"
            type="range"
            min={s.SPEED.min}
            max={s.SPEED.max}
            step={s.SPEED.step}
            value={speed}
            oninput={e => onSpeedChange(Number((e.target as HTMLInputElement).value))}
            class="game-slider"
            data-testid="speed-slider"
        />
    </div>

    <div class="setting-row">
        <label class="setting-label-group" for="thickness">
            <span class="setting-label">Thickness</span>
            <span class="setting-value">{snakeThickness}</span>
        </label>
        <input
            id="thickness"
            type="range"
            min={s.THICKNESS.min}
            max={s.THICKNESS.max}
            step={s.THICKNESS.step}
            value={snakeThickness}
            oninput={e => onThicknessChange(Number((e.target as HTMLInputElement).value))}
            class="game-slider"
            data-testid="thickness-slider"
        />
    </div>

    <div class="setting-row">
        <label class="setting-label-group" for="growth">
            <span class="setting-label">Growth / food</span>
            <span class="setting-value">{growthPerFood}</span>
        </label>
        <input
            id="growth"
            type="range"
            min={s.GROWTH_PER_FOOD.min}
            max={s.GROWTH_PER_FOOD.max}
            step={s.GROWTH_PER_FOOD.step}
            value={growthPerFood}
            oninput={e => onGrowthChange(Number((e.target as HTMLInputElement).value))}
            class="game-slider"
            data-testid="growth-slider"
        />
    </div>

    <div class="setting-row">
        <label class="setting-label-group" for="turn-angle">
            <span class="setting-label">Turn angle</span>
            <span class="setting-value">{turnAngleDegrees}°</span>
        </label>
        <input
            id="turn-angle"
            type="range"
            min={s.TURN_ANGLE.min}
            max={s.TURN_ANGLE.max}
            step={s.TURN_ANGLE.step}
            value={turnAngleDegrees}
            oninput={e => onTurnAngleChange(Number((e.target as HTMLInputElement).value))}
            class="game-slider"
            data-testid="turn-angle-slider"
        />
    </div>

    <div class="setting-row">
        <label class="setting-label-group" for="food-count">
            <span class="setting-label">Food on board</span>
            <span class="setting-value">{foodCount}</span>
        </label>
        <input
            id="food-count"
            type="range"
            min={s.FOOD_COUNT.min}
            max={s.FOOD_COUNT.max}
            step={s.FOOD_COUNT.step}
            value={foodCount}
            oninput={e => onFoodCountChange(Number((e.target as HTMLInputElement).value))}
            class="game-slider"
            data-testid="food-count-slider"
        />
    </div>

    <div class="setting-row">
        <span class="setting-label">Food type</span>
        <div class="button-row">
            <button
                type="button"
                class="chip chip-with-icon"
                class:active={foodKind === 'apple'}
                data-testid="food-kind-apple"
                onclick={() => onFoodKindChange('apple')}
            >
                <svg class="food-icon" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                        d="M12 5.5 C15.5 2.8 21 6.2 19.5 12.2 C18.5 16.5 15.2 19.8 12 19.2 C8.8 19.8 5.5 16.5 4.5 12.2 C3 6.2 8.5 2.8 12 5.5 Z"
                        fill="#e11d48"
                    />
                    <path
                        d="M12 6.2 Q13.2 3.2 12.2 2"
                        fill="none"
                        stroke="#7c2d12"
                        stroke-width="1.6"
                        stroke-linecap="round"
                    />
                    <path d="M12.4 5.2 Q17 2.5 17.2 7.2 Q14.2 6.8 12.4 5.2 Z" fill="#16a34a" />
                </svg>
                Apples
            </button>
            <button
                type="button"
                class="chip chip-with-icon"
                class:active={foodKind === 'rat'}
                data-testid="food-kind-rat"
                onclick={() => onFoodKindChange('rat')}
            >
                <svg class="food-icon" viewBox="0 0 32 24" aria-hidden="true">
                    <path
                        d="M10 13 C4 14 2 8 1 11"
                        fill="none"
                        stroke="#9a6b4f"
                        stroke-width="2"
                        stroke-linecap="round"
                    />
                    <ellipse cx="14" cy="13" rx="7" ry="5" fill="#8b6346" />
                    <ellipse cx="14.5" cy="14.5" rx="4" ry="2.2" fill="#d6b48a" />
                    <ellipse cx="8.5" cy="16" rx="2.2" ry="1.4" fill="#6b4f3a" />
                    <ellipse cx="18" cy="16.2" rx="1.6" ry="1.1" fill="#6b4f3a" />
                    <ellipse cx="20" cy="12" rx="4.2" ry="3.4" fill="#8b6346" />
                    <ellipse cx="18.5" cy="8.2" rx="1.8" ry="2.1" fill="#8b6346" transform="rotate(-20 18.5 8.2)" />
                    <ellipse cx="18.5" cy="8.4" rx="1" ry="1.2" fill="#e8a0a0" transform="rotate(-20 18.5 8.4)" />
                    <ellipse cx="21.2" cy="8.5" rx="1.5" ry="1.8" fill="#8b6346" transform="rotate(12 21.2 8.5)" />
                    <ellipse cx="21.2" cy="8.7" rx="0.85" ry="1" fill="#e8a0a0" transform="rotate(12 21.2 8.7)" />
                    <circle cx="21" cy="11.2" r="0.9" fill="#1c1917" />
                    <circle cx="21.3" cy="10.9" r="0.35" fill="#fafaf9" />
                    <ellipse cx="24.2" cy="12.8" rx="2.4" ry="1.5" fill="#c4a484" />
                    <ellipse cx="26" cy="12.5" rx="0.9" ry="0.7" fill="#f472b6" />
                </svg>
                Rats
            </button>
        </div>
    </div>

    <div class="setting-row">
        <label class="setting-label-group" for="rounds">
            <span class="setting-label">Rounds</span>
            <span class="setting-value">{totalRounds}</span>
        </label>
        <input
            id="rounds"
            type="range"
            min={s.TOTAL_ROUNDS.min}
            max={s.TOTAL_ROUNDS.max}
            step={s.TOTAL_ROUNDS.step}
            value={totalRounds}
            oninput={e => onRoundsChange(Number((e.target as HTMLInputElement).value))}
            class="game-slider"
            data-testid="rounds-slider"
        />
    </div>

    <label class="setting-checkbox">
        <input type="checkbox" bind:checked={wrapBoard} data-testid="wrap-checkbox" />
        Wrap board (no walls)
    </label>

    <div class="setting-row">
        <span class="setting-label">Head-on collisions</span>
        <div class="button-row">
            <button
                type="button"
                class="chip"
                class:active={headOnMode === 'mutual'}
                data-testid="head-on-mutual"
                onclick={() => onHeadOnChange('mutual')}>Mutual death</button
            >
            <button
                type="button"
                class="chip"
                class:active={headOnMode === 'longerWins'}
                data-testid="head-on-longer"
                onclick={() => onHeadOnChange('longerWins')}>Longer wins</button
            >
        </div>
    </div>
</div>

<style>
    .settings-panel {
        display: flex;
        flex-direction: column;
        gap: 1rem;
    }
    .setting-row {
        display: flex;
        flex-direction: column;
        gap: 0.35rem;
    }
    .setting-label-group {
        display: flex;
        justify-content: space-between;
        align-items: baseline;
    }
    .setting-label {
        font-size: 0.85rem;
        color: var(--color-text-muted, #94a3b8);
        text-transform: capitalize;
    }
    .setting-value {
        font-variant-numeric: tabular-nums;
        color: var(--game-accent-primary, #4ade80);
    }
    .game-slider {
        width: 100%;
    }
    .button-row {
        display: flex;
        flex-wrap: wrap;
        gap: 0.4rem;
    }
    .chip {
        border: 1px solid color-mix(in srgb, var(--game-accent-primary, #4ade80) 40%, transparent);
        background: transparent;
        color: inherit;
        padding: 0.45rem 0.75rem;
        min-height: 2.75rem;
        border-radius: 0.35rem;
        text-transform: capitalize;
        cursor: pointer;
        touch-action: manipulation;
    }
    .chip-with-icon {
        display: inline-flex;
        align-items: center;
        gap: 0.45rem;
    }
    .food-icon {
        width: 1.35rem;
        height: 1.35rem;
        flex-shrink: 0;
    }
    .chip.active {
        background: color-mix(in srgb, var(--game-accent-primary, #4ade80) 25%, transparent);
        border-color: var(--game-accent-primary, #4ade80);
    }
    .setting-checkbox {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        font-size: 0.85rem;
        color: var(--color-text-muted, #94a3b8);
        cursor: pointer;
    }
    .setting-checkbox input {
        accent-color: var(--game-accent-primary, #4ade80);
        cursor: pointer;
    }
</style>
