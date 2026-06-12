<script lang="ts">
    import { MAP_DEFINITIONS } from '$lib/game/maps';

    interface Props {
        mapId: string;
        onMapChange: (mapId: string) => void;
    }

    let { mapId = $bindable(), onMapChange }: Props = $props();

    const selectedMap = $derived(MAP_DEFINITIONS.find(m => m.id === mapId) ?? MAP_DEFINITIONS[0]);
</script>

<div class="map-settings">
    <div class="map-options">
        {#each MAP_DEFINITIONS as map}
            <button
                type="button"
                class="map-option"
                class:selected={mapId === map.id}
                onclick={() => {
                    mapId = map.id;
                    onMapChange(map.id);
                }}
            >
                <span class="map-name">{map.name}</span>
                <span class="map-desc">{map.description}</span>
            </button>
        {/each}
    </div>
    {#if selectedMap}
        <p class="map-preview-label">Selected: {selectedMap.name}</p>
    {/if}
</div>

<style>
    .map-options {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
    }

    .map-option {
        text-align: left;
        padding: 0.75rem 1rem;
        background: var(--bg-panel-light, rgba(30, 41, 59, 0.6));
        border: 1px solid var(--border-light);
        border-radius: var(--radius-lg, 8px);
        cursor: pointer;
        transition: border-color 0.15s, box-shadow 0.15s;
    }

    .map-option:hover {
        border-color: var(--game-accent);
    }

    .map-option.selected {
        border-color: var(--game-accent);
        box-shadow: 0 0 12px var(--game-accent-glow);
    }

    .map-name {
        display: block;
        color: var(--text-primary);
        font-weight: 600;
    }

    .map-desc {
        display: block;
        color: var(--text-tertiary);
        font-size: 0.85rem;
        margin-top: 0.25rem;
    }

    .map-preview-label {
        margin-top: 0.75rem;
        color: var(--text-tertiary);
        font-size: 0.85rem;
    }
</style>
