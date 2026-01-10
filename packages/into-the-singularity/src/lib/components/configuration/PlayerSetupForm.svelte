<script lang="ts">
    import type { Industry, Location, StartingTier } from '$lib/game/types';
    import { INDUSTRIES, LOCATIONS, STARTING_TIERS } from '$lib/game/constants';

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
    <div class="form-group">
        <label for="companyName">Company Name</label>
        <input
            id="companyName"
            type="text"
            value={companyName}
            oninput={(e) => onCompanyNameChange(e.currentTarget.value)}
            placeholder="Enter company name"
            class="input"
            required
        />
    </div>
    <div class="form-row">
        <div class="form-group">
            <label for="industry">Industry</label>
            <select
                id="industry"
                value={selectedIndustry}
                onchange={(e) => onIndustryChange(e.currentTarget.value as Industry)}
                class="select"
            >
                {#each industries as { key, name }}
                    <option value={key}>{name}</option>
                {/each}
            </select>
        </div>
        <div class="form-group">
            <label for="location">Location</label>
            <select
                id="location"
                value={selectedLocation}
                onchange={(e) => onLocationChange(e.currentTarget.value as Location)}
                class="select"
            >
                {#each locations as { key, name }}
                    <option value={key}>{name}</option>
                {/each}
            </select>
        </div>
    </div>
    <div class="form-group">
        <label for="tier">Starting Tier</label>
        <select
            id="tier"
            value={selectedTier}
            onchange={(e) => onTierChange(e.currentTarget.value as StartingTier)}
            class="select"
        >
            <option value="seed">Seed ($1M-$5M, 10-50 employees)</option>
            <option value="seriesA">Series A ($5M-$20M, 50-200 employees)</option>
            <option value="established">Established ($20M-$100M, 200-1000 employees)</option>
        </select>
    </div>
</section>

<style>
    section {
        margin-bottom: 2rem;
    }

    .form-group {
        margin-bottom: 1rem;
    }

    .form-row {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 1rem;
    }

    label {
        display: block;
        margin-bottom: 0.5rem;
        font-size: 0.9rem;
        color: #9ca3af;
    }

    .input,
    .select {
        width: 100%;
        padding: 0.75rem;
        background: rgba(0, 0, 0, 0.3);
        border: 1px solid #4b5563;
        border-radius: 8px;
        color: #e5e7eb;
        font-size: 1rem;
    }

    .input:focus,
    .select:focus {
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

    @media (max-width: 640px) {
        .form-row {
            grid-template-columns: 1fr;
        }
    }
</style>
