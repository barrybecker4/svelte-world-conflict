<script lang="ts">
    interface Props {
        gameName: string;
        baseTimeRate: number;
        onGameNameChange: (name: string) => void;
        onBaseTimeRateChange: (rate: number) => void;
    }

    let { gameName, baseTimeRate, onGameNameChange, onBaseTimeRateChange }: Props = $props();
</script>

<section class="game-settings-section">
    <h2>Game Settings</h2>
    <div class="form-group">
        <label for="gameName">Game Name</label>
        <input
            id="gameName"
            type="text"
            value={gameName}
            oninput={(e) => onGameNameChange(e.currentTarget.value)}
            placeholder="Enter game name"
            class="input"
            required
        />
    </div>
    <div class="form-group">
        <label for="baseTimeRate">Time Rate (game-days per second)</label>
        <input
            id="baseTimeRate"
            type="number"
            value={baseTimeRate}
            oninput={(e) => onBaseTimeRateChange(parseFloat(e.currentTarget.value))}
            min="1"
            max="10"
            class="input"
        />
    </div>
</section>

<style>
    section {
        margin-bottom: 2rem;
    }

    .form-group {
        margin-bottom: 1rem;
    }

    label {
        display: block;
        margin-bottom: 0.5rem;
        font-size: 0.9rem;
        color: #9ca3af;
    }

    .input {
        width: 100%;
        padding: 0.75rem;
        background: rgba(0, 0, 0, 0.3);
        border: 1px solid #4b5563;
        border-radius: 8px;
        color: #e5e7eb;
        font-size: 1rem;
    }

    .input:focus {
        outline: none;
        border-color: #a855f7;
    }

    h2 {
        margin: 0 0 1rem;
        font-size: 1rem;
        color: #9ca3af;
        text-transform: uppercase;
        letter-spacing: 0.05em;
    }
</style>
