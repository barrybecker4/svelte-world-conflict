<script lang="ts">
    import type { HumanPlayerCount, ScenarioId, ScenarioOption } from './scenarioPresets';

    interface Props {
        humanPlayerCount: HumanPlayerCount;
        selectedScenarioId: ScenarioId;
        scenarios: readonly ScenarioOption[];
        onHumanPlayerCountChange: (count: HumanPlayerCount) => void;
        onScenarioChange: (scenarioId: ScenarioId) => void;
    }

    const humanPlayerOptions: Array<{ label: string; value: HumanPlayerCount }> = [
        { label: 'Solo', value: 1 },
        { label: '2', value: 2 },
        { label: '3', value: 3 },
        { label: '4', value: 4 },
        { label: '5', value: 5 }
    ];

    let {
        humanPlayerCount,
        selectedScenarioId,
        scenarios,
        onHumanPlayerCountChange,
        onScenarioChange
    }: Props = $props();

    let isScenarioMenuOpen = $state(false);
    let hoveredScenarioId = $state<ScenarioId | null>(null);

    const selectedScenario = $derived(
        scenarios.find((scenario) => scenario.id === selectedScenarioId) ?? scenarios[0]
    );
    const previewScenario = $derived(
        scenarios.find((scenario) => scenario.id === (hoveredScenarioId ?? selectedScenarioId)) ?? selectedScenario
    );

    function handleScenarioSelect(scenarioId: ScenarioId): void {
        onScenarioChange(scenarioId);
        hoveredScenarioId = null;
        isScenarioMenuOpen = false;
    }
</script>

<section class="scenario-setup-section">
    <h2>Quick Setup</h2>
    <div class="form-row">
        <label for="humanPlayers">Number of human players</label>
        <select
            id="humanPlayers"
            class="select"
            value={humanPlayerCount}
            onchange={(e) => onHumanPlayerCountChange(Number(e.currentTarget.value) as HumanPlayerCount)}
        >
            {#each humanPlayerOptions as option}
                <option value={option.value}>{option.label}</option>
            {/each}
        </select>
    </div>
    <div class="form-row">
        <label for="scenarioTrigger">Scenarios</label>
        <div
            class="scenario-picker"
            onfocusout={(e) => {
                const nextTarget = e.relatedTarget as Node | null;
                if (!nextTarget || !e.currentTarget.contains(nextTarget)) {
                    isScenarioMenuOpen = false;
                    hoveredScenarioId = null;
                }
            }}
        >
            <button
                type="button"
                id="scenarioTrigger"
                class="scenario-trigger"
                aria-haspopup="listbox"
                aria-expanded={isScenarioMenuOpen}
                onclick={() => (isScenarioMenuOpen = !isScenarioMenuOpen)}
            >
                <span>{selectedScenario.label}</span>
                <span class="arrow">{isScenarioMenuOpen ? '▲' : '▼'}</span>
            </button>
            {#if isScenarioMenuOpen}
                <ul class="scenario-menu" role="listbox" aria-label="Scenarios">
                    {#each scenarios as scenario}
                        <li>
                            <button
                                type="button"
                                class="scenario-option"
                                class:selected={scenario.id === selectedScenarioId}
                                role="option"
                                aria-selected={scenario.id === selectedScenarioId}
                                onmouseenter={() => (hoveredScenarioId = scenario.id)}
                                onfocus={() => (hoveredScenarioId = scenario.id)}
                                onmouseleave={() => (hoveredScenarioId = null)}
                                onclick={() => handleScenarioSelect(scenario.id)}
                            >
                                {scenario.label}
                            </button>
                        </li>
                    {/each}
                </ul>
            {/if}
        </div>
    </div>

    <div class="preview-card" aria-live="polite">
        <img src={previewScenario.imagePath} alt={previewScenario.label} loading="lazy" />
        <div class="preview-text">
            <p class="preview-title">{previewScenario.label}</p>
            <p class="preview-description">{previewScenario.description}</p>
        </div>
    </div>
</section>

<style>
    section {
        margin-bottom: 0.75rem;
    }

    h2 {
        margin: 0 0 0.5rem;
        font-size: 0.85rem;
        color: #9ca3af;
        text-transform: uppercase;
        letter-spacing: 0.05em;
    }

    .form-row {
        display: grid;
        grid-template-columns: 180px 1fr;
        gap: 0.5rem 0.75rem;
        align-items: center;
        margin-bottom: 0.5rem;
    }

    label {
        font-size: 0.85rem;
        color: #9ca3af;
    }

    .select,
    .scenario-trigger {
        width: 100%;
        min-width: 0;
        padding: 0.4rem 0.5rem;
        background: rgba(0, 0, 0, 0.3);
        border: 1px solid #4b5563;
        border-radius: 6px;
        color: #e5e7eb;
        font-size: 0.9rem;
        text-align: left;
    }

    .select:focus,
    .scenario-trigger:focus {
        outline: none;
        border-color: #a855f7;
    }

    .scenario-picker {
        position: relative;
    }

    .scenario-trigger {
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: space-between;
    }

    .arrow {
        opacity: 0.8;
        font-size: 0.75rem;
    }

    .scenario-menu {
        list-style: none;
        margin: 0.25rem 0 0;
        padding: 0.25rem;
        position: absolute;
        top: 100%;
        left: 0;
        right: 0;
        z-index: 5;
        background: #1f2937;
        border: 1px solid #4b5563;
        border-radius: 8px;
        max-height: 230px;
        overflow-y: auto;
    }

    .scenario-option {
        width: 100%;
        border: 1px solid transparent;
        background: transparent;
        color: #e5e7eb;
        border-radius: 6px;
        padding: 0.4rem 0.5rem;
        text-align: left;
        cursor: pointer;
    }

    .scenario-option:hover,
    .scenario-option:focus {
        background: rgba(168, 85, 247, 0.18);
        border-color: rgba(168, 85, 247, 0.3);
        outline: none;
    }

    .scenario-option.selected {
        background: rgba(168, 85, 247, 0.3);
        border-color: rgba(168, 85, 247, 0.5);
    }

    .preview-card {
        margin-top: 0.65rem;
        border: 1px solid #374151;
        border-radius: 8px;
        overflow: hidden;
        background: rgba(0, 0, 0, 0.2);
    }

    .preview-card img {
        width: 100%;
        max-height: 170px;
        object-fit: cover;
        display: block;
    }

    .preview-text {
        padding: 0.5rem 0.6rem 0.65rem;
    }

    .preview-title {
        margin: 0;
        font-size: 0.9rem;
        color: #e5e7eb;
        font-weight: 600;
    }

    .preview-description {
        margin: 0.25rem 0 0;
        font-size: 0.8rem;
        line-height: 1.3;
        color: #9ca3af;
    }
</style>
