<script lang="ts">
    let { position }: { position: number } = $props();
</script>

<div class="prison-arrow">
    <svg viewBox="0 0 100 100" class="prison-arrow-svg">
        <defs>
            <filter id="prison-arrow-glow-{position}">
                <feGaussianBlur stdDeviation="2" result="coloredBlur"/>
                <feMerge>
                    <feMergeNode in="coloredBlur"/>
                    <feMergeNode in="SourceGraphic"/>
                </feMerge>
            </filter>
        </defs>
        <!-- Arrow pointing diagonally down-left (toward position 0) -->
        <path d="M 85 25 L 35 70"
              stroke="#efd4d4"
              stroke-width="6"
              fill="none"
              stroke-linecap="round"
              stroke-linejoin="round"
              filter="url(#prison-arrow-glow-{position})"/>
        <!-- Arrowhead pointing down-left -->
        <polygon points="20,85 30,65 35,80"
                 fill="#efd4d4"
                 stroke="#efd4d4"
                 stroke-width="2"
                 filter="url(#prison-arrow-glow-{position})"/>
    </svg>
</div>

<style>
    .prison-arrow {
        position: absolute;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -40%);
        width: clamp(3rem, 5vw, 5rem);
        height: clamp(3rem, 5vw, 5rem);
        z-index: 10;
        pointer-events: none;
    }

    .prison-arrow-svg {
        width: 100%;
        height: 100%;
        filter: drop-shadow(0 0 4px rgba(39, 68, 68, 0.8))
                drop-shadow(0 0 2px rgba(39, 68, 68, 0.6));
    }
</style>

