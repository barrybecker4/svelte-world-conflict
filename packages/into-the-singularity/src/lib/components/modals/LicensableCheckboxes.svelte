<script lang="ts">
    interface Props {
        ids: string[];
        selectedIds: string[];
        getName: (id: string) => string;
        onToggle: (id: string, checked: boolean) => void;
    }

    let { ids, selectedIds, getName, onToggle }: Props = $props();

    function handleChange(id: string, e: Event) {
        const checked = (e.target as HTMLInputElement).checked;
        onToggle(id, checked);
    }
</script>

<div class="flex flex-wrap gap-2 mb-2">
    {#each ids as id}
        <label class="inline-flex items-center gap-1">
            <input
                type="checkbox"
                checked={selectedIds.includes(id)}
                onchange={(e) => handleChange(id, e)}
            />
            <span>{getName(id)}</span>
        </label>
    {/each}
</div>
