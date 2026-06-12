<script lang="ts">
    import { MAP_DEFINITIONS } from '$lib/game/maps';
    import MapPreviewThumbnail from './MapPreviewThumbnail.svelte';

    interface Props {
        mapId: string;
        onMapChange: (mapId: string) => void;
    }

    let { mapId = $bindable(), onMapChange }: Props = $props();

    const selectedMap = $derived(MAP_DEFINITIONS.find(m => m.id === mapId) ?? MAP_DEFINITIONS[0]);

    function handleMapSelect(event: Event) {
        const id = (event.currentTarget as HTMLSelectElement).value;
        mapId = id;
        onMapChange(id);
    }
</script>

<div class="map-settings">
    <select
        class="map-select"
        aria-label="Arena map"
        data-testid="map-select"
        value={mapId}
        onchange={handleMapSelect}
    >
        {#each MAP_DEFINITIONS as map (map.id)}
            <option value={map.id}>{map.name}</option>
        {/each}
    </select>

    {#if selectedMap}
        <div class="map-preview">
            <MapPreviewThumbnail map={selectedMap} />
            <p class="map-description">{selectedMap.description}</p>
        </div>
    {/if}
</div>

<style>
    .map-select {
        width: 100%;
        padding: 0.6rem 0.75rem;
        background: var(--bg-panel-light, rgba(30, 41, 59, 0.6));
        border: 1px solid var(--border-light);
        border-radius: var(--radius-lg, 8px);
        color: var(--text-primary);
        font-size: 0.95rem;
        cursor: pointer;
    }

    .map-select:hover {
        border-color: var(--border-medium);
    }

    .map-select:focus {
        outline: none;
        border-color: var(--game-accent);
        box-shadow: 0 0 0 2px var(--game-accent-glow);
    }

    .map-preview {
        display: flex;
        align-items: flex-start;
        gap: 0.75rem;
        margin-top: 0.75rem;
    }

    .map-description {
        margin: 0;
        color: var(--text-secondary);
        font-size: 0.85rem;
        line-height: 1.45;
    }
</style>
