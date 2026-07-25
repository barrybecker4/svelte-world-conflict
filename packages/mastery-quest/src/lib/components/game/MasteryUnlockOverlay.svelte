<script lang="ts">
    interface Props {
        type: 'subSkill' | 'overall';
        name: string;
        onDismiss: () => void;
    }

    let { type, name, onDismiss }: Props = $props();
</script>

<div
    class="overlay"
    role="dialog"
    aria-modal="true"
    aria-label="Mastery unlocked"
    onclick={e => {
        if (e.target === e.currentTarget) onDismiss();
    }}
    onkeydown={e => e.key === 'Escape' && onDismiss()}
    tabindex="-1"
>
    <div class="overlay-content">
        {#if type === 'overall'}
            <div class="star-burst">★★★</div>
            <h2 class="title overall">Overall Mastery!</h2>
            <p class="subtitle">You have achieved mastery of</p>
            <p class="subject">{name}</p>
        {:else}
            <div class="star-burst">★</div>
            <h2 class="title sub-skill">Sub-Skill Mastered!</h2>
            <p class="subtitle">You have mastered</p>
            <p class="subject">{name}</p>
        {/if}
        <button class="dismiss-btn" onclick={onDismiss} type="button">Continue</button>
    </div>
</div>

<style>
    .overlay {
        position: fixed;
        inset: 0;
        background: rgba(0, 0, 0, 0.7);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 100;
        backdrop-filter: blur(4px);
        animation: fade-in 0.3s ease;
    }
    @keyframes fade-in {
        from {
            opacity: 0;
        }
        to {
            opacity: 1;
        }
    }
    .overlay-content {
        background: oklch(0.16 0.03 240);
        border: 2px solid oklch(0.55 0.2 90);
        border-radius: 1rem;
        padding: 2.5rem 2rem;
        text-align: center;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.5rem;
        max-width: 360px;
        animation: pop-in 0.4s cubic-bezier(0.34, 1.56, 0.64, 1);
    }
    @keyframes pop-in {
        from {
            transform: scale(0.6);
            opacity: 0;
        }
        to {
            transform: scale(1);
            opacity: 1;
        }
    }
    .star-burst {
        font-size: 2.5rem;
        color: oklch(0.82 0.22 90);
        animation: spin 0.6s ease;
    }
    @keyframes spin {
        from {
            transform: rotate(-30deg) scale(0);
        }
        to {
            transform: rotate(0) scale(1);
        }
    }
    .title {
        font-size: 1.5rem;
        font-weight: 800;
        margin: 0.25rem 0;
    }
    .title.overall {
        color: oklch(0.82 0.22 90);
    }
    .title.sub-skill {
        color: oklch(0.72 0.18 210);
    }
    .subtitle {
        font-size: 0.9rem;
        color: oklch(0.6 0.02 240);
        margin: 0;
    }
    .subject {
        font-size: 1.1rem;
        font-weight: 700;
        color: oklch(0.9 0.05 240);
        margin: 0;
    }
    .dismiss-btn {
        margin-top: 1.25rem;
        padding: 0.6rem 2rem;
        background: oklch(0.55 0.18 210);
        border: none;
        border-radius: 0.5rem;
        color: white;
        font-size: 1rem;
        font-weight: 600;
        cursor: pointer;
    }
    .dismiss-btn:hover {
        background: oklch(0.62 0.2 210);
    }
</style>
