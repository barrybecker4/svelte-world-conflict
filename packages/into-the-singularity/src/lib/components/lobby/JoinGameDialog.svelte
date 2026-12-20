<script lang="ts">
    import { Modal } from 'shared-ui';
    import type { PlayerSetup, Industry, Location, StartingTier } from '#lib/game/types.js';
    import { INDUSTRIES, LOCATIONS, STARTING_TIER_OPTIONS } from '#lib/game/constants/index.js';
    import { formatCompactCurrency, getCompactNumberTooltip } from '#lib/utils/compactNumberFormatting.js';
    import { PLAYER_NAME_MAX_LENGTH } from 'multiplayer-framework/shared';

    interface Props {
        isOpen?: boolean;
        playerName?: string;
        submitting?: boolean;
        submitError?: string | null;
        onsubmit?: (setup: PlayerSetup) => void;
        onclose?: () => void;
    }

    let { isOpen = false, playerName = '', submitting = false, submitError = null, onsubmit, onclose }: Props = $props();

    let companyNameInput: HTMLInputElement;

    // Focus input when modal opens
    $effect(() => {
        if (isOpen && companyNameInput) {
            // Use setTimeout to ensure the modal is fully rendered
            setTimeout(() => {
                companyNameInput.focus();
            }, 0);
        }
    });

    // Form state
    let companyName = $state('');
    let selectedIndustry: Industry = $state('ai_ml');
    let selectedLocation: Location = $state('san_francisco');
    let selectedTier: StartingTier = $state('small');
    let error: string | null = $state(null);

    // Convert constants to arrays for iteration
    const industries = Object.entries(INDUSTRIES).map(([key, config]) => ({
        key: key as Industry,
        name: config.name
    }));

    const locations = Object.entries(LOCATIONS).map(([key, config]) => ({
        key: key as Location,
        name: config.name
    }));

    const tiers = STARTING_TIER_OPTIONS.map(tier => ({
        key: tier.tier,
        name: tier.label,
        capitalRange: tier.capitalRange,
        employeeRange: tier.employeeRange
    }));

    // Update company name when dialog opens or playerName changes
    $effect(() => {
        if (isOpen && playerName) {
            companyName = playerName;
        }
    });

    function handleSubmit() {
        if (!isOpen || submitting) return;
        error = null;

        // Validate
        if (!companyName?.trim()) {
            error = 'Company name is required';
            return;
        }

        const playerSetup: PlayerSetup = {
            companyName: companyName.trim(),
            industry: selectedIndustry,
            location: selectedLocation,
            startingTier: selectedTier
        };

        onsubmit?.(playerSetup);
    }

    function handleCancel() {
        if (submitting) return;
        error = null;
        onclose?.();
    }
</script>

<Modal {isOpen} title="Join Game - Configure Your Company" width="500px" onclose={handleCancel}>
    <div class="join-dialog-content">
        {#if error || submitError}
            <div class="error-message" role="alert">{error ?? submitError}</div>
        {/if}

        <form
            onsubmit={e => {
                e.preventDefault();
                handleSubmit();
            }}
            class="join-form"
        >
            <div class="form-group" title="Unique identifier for the company that you will control in the game">
                <label for="companyName">Company Name</label>
                <input
                    id="companyName"
                    type="text"
                    bind:value={companyName}
                    bind:this={companyNameInput}
                    placeholder="Enter company name"
                    class="input"
                    maxlength={PLAYER_NAME_MAX_LENGTH}
                    required
                />
            </div>

            <div class="form-row">
                <div
                    class="form-group"
                    title="Each industry has certain advantages/disadvantages and different budget allocation guidelines"
                >
                    <label for="industry">Industry</label>
                    <select id="industry" bind:value={selectedIndustry} class="select">
                        {#each industries as { key, name }}
                            <option value={key}>{name}</option>
                        {/each}
                    </select>
                </div>

                <div
                    class="form-group"
                    title="Different cities around the world have unique regulatory environments and available resources"
                >
                    <label for="location">Location</label>
                    <select id="location" bind:value={selectedLocation} class="select">
                        {#each locations as { key, name }}
                            <option value={key}>{name}</option>
                        {/each}
                    </select>
                </div>
            </div>

            <div class="form-group" title="A small company is nimble, but a large one has more resources initially">
                <label for="tier">Starting Tier</label>
                <select id="tier" bind:value={selectedTier} class="select">
                    {#each tiers as { key, name, capitalRange, employeeRange }}
                        <option
                            value={key}
                            title={getCompactNumberTooltip(Math.max(capitalRange[0], capitalRange[1])) ?? undefined}
                        >
                            {name} ({formatCompactCurrency(capitalRange[0])}-{formatCompactCurrency(capitalRange[1])}, {employeeRange[0]}-{employeeRange[1]}
                            employees)
                        </option>
                    {/each}
                </select>
            </div>

            <div class="form-actions">
                <button type="button" class="btn btn-cancel" disabled={submitting} onclick={handleCancel}> Cancel </button>
                <button type="submit" class="btn btn-submit" disabled={submitting}>
                    {submitting ? 'Joining...' : 'Join game'}
                </button>
            </div>
        </form>
    </div>
</Modal>

<style>
    .join-dialog-content {
        padding: 1.5rem;
        color: #e5e7eb;
    }

    .error-message {
        background: rgba(239, 68, 68, 0.1);
        border: 1px solid #ef4444;
        padding: 0.75rem;
        border-radius: 8px;
        color: #fca5a5;
        margin-bottom: 1rem;
    }

    .join-form {
        display: flex;
        flex-direction: column;
        gap: 1rem;
    }

    .form-group {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
    }

    .form-row {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 1rem;
    }

    label {
        font-size: 0.875rem;
        font-weight: 500;
        color: #d1d5db;
    }

    .input,
    .select {
        padding: 0.75rem;
        background: rgba(0, 0, 0, 0.3);
        border: 1px solid #4b5563;
        border-radius: 8px;
        color: #e5e7eb;
        font-size: 1rem;
        font-family: inherit;
    }

    .input:focus,
    .select:focus {
        outline: none;
        border-color: #a855f7;
    }

    .select {
        cursor: pointer;
    }

    .form-actions {
        display: flex;
        gap: 1rem;
        justify-content: flex-end;
        margin-top: 1rem;
    }

    .btn {
        padding: 0.75rem 1.5rem;
        border: none;
        border-radius: 8px;
        font-size: 1rem;
        font-weight: 600;
        cursor: pointer;
        transition: all 0.2s;
    }

    .btn-cancel {
        background: rgba(107, 114, 128, 0.3);
        color: #e5e7eb;
        border: 1px solid #4b5563;
    }

    .btn-cancel:hover {
        background: rgba(107, 114, 128, 0.5);
    }

    .btn-submit {
        background: linear-gradient(135deg, #7c3aed, #a855f7);
        color: white;
    }

    .btn-submit:hover {
        background: linear-gradient(135deg, #6d28d9, #9333ea);
    }

    .btn:disabled {
        opacity: 0.5;
        cursor: not-allowed;
    }
</style>
