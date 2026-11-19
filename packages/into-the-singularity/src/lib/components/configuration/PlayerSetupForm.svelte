<script lang="ts">
    import type { Industry, Location, StartingTier } from '#lib/game/types.js';
    import { INDUSTRIES, LOCATIONS, STARTING_TIER_OPTIONS } from '#lib/game/constants/index.js';
    import { MetricTooltip } from 'shared-ui';
    import { PLAYER_NAME_MAX_LENGTH } from 'multiplayer-framework/shared';

    interface Props {
        companyName: string;
        selectedIndustry: Industry;
        selectedLocation: Location;
        selectedTier: StartingTier;
        onCompanyNameChange: (name: string) => void;
        onIndustryChange: (industry: Industry) => void;
        onLocationChange: (location: Location) => void;
        onTierChange: (tier: StartingTier) => void;
    }

    let {
        companyName,
        selectedIndustry,
        selectedLocation,
        selectedTier,
        onCompanyNameChange,
        onIndustryChange,
        onLocationChange,
        onTierChange
    }: Props = $props();

    const industries = Object.entries(INDUSTRIES).map(([key, config]) => ({
        key: key as Industry,
        name: config.name
    }));

    const locations = Object.entries(LOCATIONS).map(([key, config]) => ({
        key: key as Location,
        name: config.name
    }));
</script>

<section class="player-setup-section">
    <h2>Your Company</h2>
    <div class="form-row">
        <label for="companyName">
            <MetricTooltip text="Unique identifier for the company that you will control in the game"
                >Company Name</MetricTooltip
            >
        </label>
        <input
            id="companyName"
            type="text"
            value={companyName}
            oninput={e => onCompanyNameChange(e.currentTarget.value)}
            placeholder="Enter company name"
            class="input"
            maxlength={PLAYER_NAME_MAX_LENGTH}
            required
        />
    </div>
    <div class="form-row form-row-two">
        <div class="field-group">
            <label for="industry">
                <MetricTooltip
                    text="Each industry has certain advantages/disadvantages and different budget allocation guidelines"
                    >Industry</MetricTooltip
                >
            </label>
            <select
                id="industry"
                value={selectedIndustry}
                onchange={e => onIndustryChange(e.currentTarget.value as Industry)}
                class="select"
            >
                {#each industries as { key, name }}
                    <option value={key}>{name}</option>
                {/each}
            </select>
        </div>
        <div class="field-group">
            <label for="location">
                <MetricTooltip
                    text="Different cities around the world have unique regulatory environments, employee specialties, costs, and available resources"
                    >Location</MetricTooltip
                >
            </label>
            <select
                id="location"
                value={selectedLocation}
                onchange={e => onLocationChange(e.currentTarget.value as Location)}
                class="select"
            >
                {#each locations as { key, name }}
                    <option value={key}>{name}</option>
                {/each}
            </select>
        </div>
    </div>
    <div class="form-row">
        <label for="tier">
            <MetricTooltip text="A small company is nimble, but a large one has more resources initially"
                >Starting Tier</MetricTooltip
            >
        </label>
        <select
            id="tier"
            value={selectedTier}
            onchange={e => onTierChange(e.currentTarget.value as StartingTier)}
            class="select"
        >
            {#each STARTING_TIER_OPTIONS as tier}
                <option value={tier.tier}>{tier.optionLabel}</option>
            {/each}
        </select>
    </div>
</section>

<style>
    section {
        margin-bottom: 0.75rem;
    }

    .form-row {
        display: grid;
        grid-template-columns: 120px 1fr;
        gap: 0.5rem 0.75rem;
        align-items: center;
        margin-bottom: 0.5rem;
    }

    .form-row-two {
        grid-template-columns: 1fr 1fr;
    }

    .field-group {
        display: grid;
        grid-template-columns: 120px 1fr;
        gap: 0.5rem 0.75rem;
        align-items: center;
    }

    label {
        font-size: 0.85rem;
        color: #9ca3af;
    }

    .input,
    .select {
        width: 100%;
        min-width: 0;
        padding: 0.4rem 0.5rem;
        background: rgba(0, 0, 0, 0.3);
        border: 1px solid #4b5563;
        border-radius: 6px;
        color: #e5e7eb;
        font-size: 0.9rem;
    }

    .input:focus,
    .select:focus {
        outline: none;
        border-color: #a855f7;
    }

    h2 {
        margin: 0 0 0.5rem;
        font-size: 0.85rem;
        color: #9ca3af;
        text-transform: uppercase;
        letter-spacing: 0.05em;
    }

    @media (max-width: 520px) {
        .form-row-two {
            grid-template-columns: 1fr;
        }
    }
</style>
