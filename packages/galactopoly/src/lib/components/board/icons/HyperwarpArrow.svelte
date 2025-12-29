<script lang="ts">
    let { position }: { position: number } = $props();
</script>

<div class="hyperwarp-arrow">
    <svg viewBox="0 0 100 100" class="hyperwarp-arrow-svg">
        <defs>
            <filter id="glow-{position}">
                <feGaussianBlur stdDeviation="3" result="coloredBlur"/>
                <feMerge>
                    <feMergeNode in="coloredBlur"/>
                    <feMergeNode in="SourceGraphic"/>
                </feMerge>
            </filter>
        </defs>
        <!-- Backwards L: top-right, down right edge, along bottom edge, arrowhead left -->
        <path d="M 95 5 L 95 90 L 15 90"
              stroke="white"
              stroke-width="8"
              fill="none"
              stroke-linecap="round"
              stroke-linejoin="round"
              filter="url(#glow-{position})"/>
        <!-- Arrowhead pointing left - filled triangle -->
        <polygon points="5,90 25,80 25,100"
                 fill="white"
                 stroke="white"
                 stroke-width="1"
                 filter="url(#glow-{position})"/>
    </svg>
</div>

<style>
    .hyperwarp-arrow {
        position: absolute;
        top: 5%;
        left: 50%;
        transform: translateX(-50%);
        width: clamp(2rem, 4vw, 4rem);
        height: clamp(2rem, 4vw, 4rem);
        z-index: 10;
        animation: pulse-arrow 2s ease-in-out infinite;
        pointer-events: none;
    }

    .hyperwarp-arrow-svg {
        width: 100%;
        height: 100%;
        filter: drop-shadow(0 0 10px rgba(74, 222, 128, 1))
                drop-shadow(0 0 20px rgba(74, 222, 128, 0.8))
                drop-shadow(0 0 30px rgba(74, 222, 128, 0.6));
    }

    @keyframes pulse-arrow {
        0%, 100% {
            transform: translateX(-50%) scale(1);
            opacity: 1;
        }
        50% {
            transform: translateX(-50%) scale(1.2);
            opacity: 0.8;
        }
    }
</style>

