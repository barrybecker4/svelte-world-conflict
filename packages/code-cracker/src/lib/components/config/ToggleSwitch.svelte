<script lang="ts">
    interface Props {
        label: string;
        checked: boolean;
        testid?: string;
        title?: string;
        onCheckedChange?: (checked: boolean) => void;
    }

    let { label, checked = $bindable(), testid, title, onCheckedChange }: Props = $props();

    function toggle() {
        const next = !checked;
        if (onCheckedChange) {
            onCheckedChange(next);
        } else {
            checked = next;
        }
    }
</script>

<div class="toggle-row">
    <button
        type="button"
        class="switch"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        {title}
        onclick={toggle}
        data-testid={testid}
    >
        <span class="track" class:on={checked} aria-hidden="true">
            <span class="knob"></span>
        </span>
    </button>
    <span class="label">{label}</span>
</div>

<style>
    .toggle-row {
        display: flex;
        align-items: center;
        gap: 0.75rem;
        min-height: 44px;
    }

    .switch {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-width: 44px;
        min-height: 44px;
        padding: 0;
        border: none;
        background: transparent;
        cursor: pointer;
        touch-action: manipulation;
    }

    .switch:focus-visible {
        outline: 2px solid var(--cc-cfg-focus, #93c5fd);
        outline-offset: 2px;
        border-radius: 0.35rem;
    }

    .track {
        position: relative;
        width: 44px;
        height: 26px;
        border-radius: 999px;
        background: transparent;
        border: 2px solid #64748b;
        transition:
            background 0.15s ease,
            border-color 0.15s ease;
    }

    .track.on {
        background: var(--cc-cfg-accent, #2a5bd7);
        border-color: var(--cc-cfg-accent, #2a5bd7);
    }

    .knob {
        position: absolute;
        top: 2px;
        left: 2px;
        width: 18px;
        height: 18px;
        border-radius: 50%;
        background: #e2e8f0;
        transition: transform 0.15s ease;
    }

    .track.on .knob {
        transform: translateX(18px);
    }

    .label {
        font-size: 0.9rem;
        font-weight: 600;
        color: #e2e8f0;
    }
</style>
