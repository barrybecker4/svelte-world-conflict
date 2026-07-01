<script lang="ts">
    import PlayerHistoryTable from './PlayerHistoryTable.svelte';
    import type { PlayerHistoryRow } from '../../types';

    interface Props {
        rows: PlayerHistoryRow[];
        hoverColor?: string;
    }

    let { rows, hoverColor }: Props = $props();
</script>

<div class="demo">
    <PlayerHistoryTable {rows} {hoverColor} />
</div>

<style>
    .demo {
        display: grid;
        grid-template-columns: 1fr 1fr;
        padding: 1rem;
        background: #0f172a;
    }
</style>
