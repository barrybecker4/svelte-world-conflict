<script lang="ts">
    import { MAX_PLAYERS, MIN_PLAYERS } from '$lib/game/constants';

    interface Props {
        maxPlayers: number;
    }

    let { maxPlayers = $bindable() }: Props = $props();
</script>

<label>
    Player seats (1–{MAX_PLAYERS})
    <input type="number" min={MIN_PLAYERS} max={MAX_PLAYERS} bind:value={maxPlayers} />
</label>

<style>
    label {
        display: flex;
        flex-direction: column;
        gap: 0.35rem;
        font-size: 0.875rem;
    }

    input {
        padding: 0.5rem 0.65rem;
        border-radius: 0.5rem;
        border: 1px solid var(--color-border, #3a4556);
        background: var(--bg-page, #1b222c);
        color: #fafafa;
    }
</style>
