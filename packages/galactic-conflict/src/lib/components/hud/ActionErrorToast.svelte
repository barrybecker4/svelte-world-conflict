<script lang="ts">
    interface Props {
        message: string;
        onDismiss: () => void;
    }

    let { message, onDismiss }: Props = $props();
</script>

<div class="action-error-toast" role="alert">
    <span class="error-icon">⚠️</span>
    <span class="error-message">{message}</span>
    <button class="error-dismiss" onclick={onDismiss}>×</button>
</div>

<style>
    .action-error-toast {
        position: fixed;
        bottom: 2rem;
        left: 50%;
        transform: translateX(-50%);
        background: rgba(220, 38, 38, 0.95);
        color: white;
        padding: 0.75rem 1rem;
        border-radius: 0.5rem;
        display: flex;
        align-items: center;
        gap: 0.5rem;
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
        z-index: 1000;
        animation: slideUp 0.3s ease-out;
    }

    @keyframes slideUp {
        from {
            opacity: 0;
            transform: translateX(-50%) translateY(1rem);
        }
        to {
            opacity: 1;
            transform: translateX(-50%) translateY(0);
        }
    }

    .error-icon {
        font-size: 1.1rem;
    }

    .error-message {
        font-size: 0.9rem;
        font-weight: 500;
    }

    .error-dismiss {
        background: none;
        border: none;
        color: white;
        font-size: 1.2rem;
        cursor: pointer;
        padding: 0 0.25rem;
        opacity: 0.8;
        transition: opacity 0.2s;
    }

    .error-dismiss:hover {
        opacity: 1;
    }
</style>
