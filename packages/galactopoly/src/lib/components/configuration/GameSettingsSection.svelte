<script lang="ts">
    import { Button, AudioButton } from 'shared-ui';
    import type { GameSettings } from '$lib/game/entities/gameTypes';
    import { GALACTOPOLY_CONSTANTS } from '$lib/game/constants/gameConstants';
    import { audioSystem, SOUNDS } from '$lib/client/audio';

    interface Props {
        settings: GameSettings;
        showSoundTestModal: boolean;
        onSettingsChange: (settings: GameSettings) => void;
        onShowSoundTest: () => void;
    }

    let { settings, showSoundTestModal, onSettingsChange, onShowSoundTest }: Props = $props();

    function updateSetting<K extends keyof GameSettings>(key: K, value: GameSettings[K]) {
        onSettingsChange({ ...settings, [key]: value });
    }
</script>

<div class="settings-section">
    <h3>Game Settings</h3>
    <div class="audio-section">
        <h4>Audio</h4>
        <div class="audio-controls">
            <AudioButton {audioSystem} testSound={SOUNDS.CLICK} />
            {#if import.meta.env.DEV}
                <Button
                    variant="secondary"
                    size="sm"
                    onclick={onShowSoundTest}
                    title="Test all game sounds"
                >
                    🎵 Test Sounds
                </Button>
            {/if}
        </div>
    </div>
    <label title="Multiplies the cost of all properties. Lower values make properties cheaper, higher values make them more expensive.">
        Planets Cost Multiple: {settings.planetsCostMultiple}x
        <input
            type="range"
            min={GALACTOPOLY_CONSTANTS.PLANETS_COST_MULTIPLE_MIN}
            max={GALACTOPOLY_CONSTANTS.PLANETS_COST_MULTIPLE_MAX}
            step={GALACTOPOLY_CONSTANTS.PLANETS_COST_MULTIPLE_STEP}
            value={settings.planetsCostMultiple}
            oninput={(e) => updateSetting('planetsCostMultiple', Number((e.target as HTMLInputElement).value))}
        />
    </label>
    <label title="The fixed amount of credits awarded when landing on the Lottery space. Higher values make the lottery more rewarding.">
        Fixed Lottery Payout: {settings.fixedLotteryPayout}
        <input
            type="range"
            min={GALACTOPOLY_CONSTANTS.FIXED_LOTTERY_PAYOUT_MIN}
            max={GALACTOPOLY_CONSTANTS.FIXED_LOTTERY_PAYOUT_MAX}
            value={settings.fixedLotteryPayout}
            oninput={(e) => updateSetting('fixedLotteryPayout', Number((e.target as HTMLInputElement).value))}
        />
    </label>
    <label title="If enabled, the lottery payout includes all fees collected from players (taxes, rent, etc.). If disabled, the lottery pays a fixed amount regardless of fees.">
        <input
            type="checkbox"
            checked={settings.lotteryIncludesFees}
            onchange={(e) => updateSetting('lotteryIncludesFees', (e.target as HTMLInputElement).checked)}
        />
        Lottery Includes Fees
    </label>
    <label title="If enabled, all properties are randomly distributed evenly among players at the start of the game. If disabled, properties start unowned and must be purchased normally.">
        <input
            type="checkbox"
            checked={settings.randomPropertyDistribution}
            onchange={(e) => updateSetting('randomPropertyDistribution', (e.target as HTMLInputElement).checked)}
        />
        Distribute all Properties at the Start
    </label>
    <label title="If enabled, the first player is randomly selected. If disabled, turns follow slot order (creator goes first).">
        <input
            type="checkbox"
            checked={settings.randomTurnOrder ?? true}
            onchange={(e) => updateSetting('randomTurnOrder', (e.target as HTMLInputElement).checked)}
        />
        Random Turn Order
    </label>
    <label title="The amount of credits awarded each time a player passes or lands on the Hyperwarp (Go) space. Higher values provide more income per lap around the board.">
        Hyperwarp Passing Amount: {settings.hyperwarpPassingAmount}
        <input
            type="range"
            min={GALACTOPOLY_CONSTANTS.HYPERWARP_PASSING_AMOUNT_MIN}
            max={GALACTOPOLY_CONSTANTS.HYPERWARP_PASSING_AMOUNT_MAX}
            value={settings.hyperwarpPassingAmount}
            oninput={(e) => updateSetting('hyperwarpPassingAmount', Number((e.target as HTMLInputElement).value))}
        />
    </label>
</div>

<style>
    .settings-section {
        margin-bottom: 2rem;
    }

    label {
        display: block;
        margin: 1rem 0;
    }

    input[type="range"] {
        width: 100%;
    }

    .audio-section {
        margin: 1rem 0;
        padding: 1rem;
        background: rgba(55, 65, 81, 0.3);
        border-radius: 0.25rem;
    }

    .audio-section h4 {
        margin: 0 0 0.5rem 0;
        font-size: 1rem;
    }

    .audio-controls {
        display: flex;
        align-items: center;
        gap: 0.5rem;
    }
</style>
