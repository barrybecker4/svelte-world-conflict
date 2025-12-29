<script lang="ts">
    import DiceDisplay from './DiceDisplay.svelte';
    
    let { 
        dice = [],
        color = '#2563eb',
        offsetX = 10,
        innerOffset = 0
    }: {
        dice?: number[];
        color?: string;
        offsetX?: number;
        innerOffset?: number;
    } = $props();
</script>

<svg width="200" height="100" viewBox="0 0 200 100" style="background: #1e293b; padding: 20px; border-radius: 8px;">
    <DiceDisplay {dice} {color} {offsetX} {innerOffset} />
</svg>

