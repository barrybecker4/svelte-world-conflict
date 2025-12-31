<script lang="ts">
    let { message = '', isVisible = true, onComplete = () => {}, color = '#ef4444', duration = 3000 }: {
        message?: string;
        isVisible?: boolean;
        onComplete?: () => void;
        color?: string;
        duration?: number;
    } = $props();

    let animationComplete = $state(false);
    let timer: ReturnType<typeof setTimeout> | null = null;
    let animating = $state(false);
    let fadingOut = $state(false);

    $effect(() => {
        if (message && isVisible) {
            animationComplete = false;
            animating = false;
            fadingOut = false;

            setTimeout(() => {
                animating = true;
            }, 10);

            if (timer) {
                clearTimeout(timer);
            }

            timer = setTimeout(() => {
                fadingOut = true;
                setTimeout(() => {
                    animationComplete = true;
                    onComplete();
                }, 500);
            }, duration - 500);
        }
    });

    function skipBanner() {
        if (timer) {
            clearTimeout(timer);
        }
        animationComplete = true;
        onComplete();
    }
</script>

{#if isVisible && !animationComplete && message}
    <div
        class="banner-container"
        onclick={skipBanner}
        onkeydown={e => e.key === 'Enter' && skipBanner()}
        role="button"
        tabindex="0"
    >
        <div
            class="banner"
            class:animating
            class:fading-out={fadingOut}
            style="background: {color};"
        >
            {message}
        </div>
    </div>
{/if}

<style>
    .banner-container {
        position: fixed;
        top: calc(50% + 10rem);
        left: 50%;
        transform: translateX(-50%);
        z-index: 1000;
        pointer-events: auto;
    }

    .banner {
        padding: 1.5rem 3rem;
        border-radius: 0.5rem;
        font-size: 1.5rem;
        font-weight: 700;
        color: white;
        text-align: center;
        box-shadow: 0 10px 25px rgba(0, 0, 0, 0.5);
        opacity: 0;
        transform: translateY(-20px);
        transition: opacity 0.3s ease, transform 0.3s ease;
        min-width: 300px;
        max-width: 600px;
    }

    .banner.animating {
        opacity: 1;
        transform: translateY(0);
    }

    .banner.fading-out {
        opacity: 0;
        transform: translateY(-20px);
    }
</style>

