<script lang="ts">
    import { onDestroy } from 'svelte';
    import type { Snippet } from 'svelte';

    export type ComparisonTooltipRow = {
        companyName: string;
        /** Single-line metric text (right-aligned in the tooltip). */
        value: string;
        isViewer?: boolean;
    };

    interface Props {
        title?: string;
        rows: ComparisonTooltipRow[];
        placement?: 'top' | 'bottom';
        /** Extra classes on the hover/focus trigger (e.g. inline vs block). */
        triggerClass?: string;
        children: Snippet;
    }

    const HOVER_CLOSE_MS = 200;

    let {
        title = undefined,
        rows,
        placement = 'top',
        triggerClass = 'cursor-help border-b border-dotted border-gray-500 border-opacity-60',
        children
    }: Props = $props();

    let showTooltip = $state(false);
    let tooltipElement: HTMLDivElement | null = $state(null);
    let triggerElement: HTMLSpanElement | null = $state(null);
    let hideTimer: ReturnType<typeof setTimeout> | null = null;

    function clearHideTimer() {
        if (hideTimer !== null) {
            clearTimeout(hideTimer);
            hideTimer = null;
        }
    }

    function scheduleHide() {
        clearHideTimer();
        hideTimer = setTimeout(() => {
            showTooltip = false;
            hideTimer = null;
        }, HOVER_CLOSE_MS);
    }

    function updateTooltipPosition() {
        if (tooltipElement && triggerElement) {
            const rect = triggerElement.getBoundingClientRect();
            const centerX = rect.left + rect.width / 2;
            tooltipElement.style.left = `${centerX}px`;
            if (placement === 'bottom') {
                tooltipElement.style.top = `${rect.bottom + 8}px`;
            } else {
                tooltipElement.style.top = `${rect.top}px`;
            }
        }
    }

    function populatePortal(el: HTMLDivElement) {
        el.replaceChildren();
        if (title) {
            const titleEl = document.createElement('div');
            titleEl.className = 'metric-tooltip-comparison-title';
            titleEl.textContent = title;
            el.appendChild(titleEl);
        }
        const body = document.createElement('div');
        body.className = 'metric-tooltip-comparison-body';
        for (const row of rows) {
            const wrap = document.createElement('div');
            wrap.className =
                'metric-tooltip-comparison-row' +
                (row.isViewer ? ' metric-tooltip-comparison-row--viewer' : '');
            const nameEl = document.createElement('span');
            nameEl.className = 'metric-tooltip-comparison-row-name';
            nameEl.textContent = row.companyName;
            const valEl = document.createElement('span');
            valEl.className = 'metric-tooltip-comparison-row-value';
            valEl.textContent = row.value;
            wrap.appendChild(nameEl);
            wrap.appendChild(valEl);
            body.appendChild(wrap);
        }
        el.appendChild(body);
    }

    $effect(() => {
        if (showTooltip && triggerElement) {
            const baseClass =
                placement === 'bottom'
                    ? 'metric-tooltip-comparison-portal metric-tooltip-portal-bottom'
                    : 'metric-tooltip-comparison-portal';

            if (typeof document === 'undefined') {
                return undefined;
            }

            if (!tooltipElement) {
                const el = document.createElement('div');
                el.setAttribute('role', 'tooltip');
                document.body.appendChild(el);
                tooltipElement = el;
            }
            tooltipElement.className = baseClass;
            populatePortal(tooltipElement);
            title;
            rows;
            updateTooltipPosition();

            const onPortalEnter = () => {
                clearHideTimer();
            };
            const onPortalLeave = () => {
                scheduleHide();
            };
            tooltipElement.addEventListener('mouseenter', onPortalEnter);
            tooltipElement.addEventListener('mouseleave', onPortalLeave);

            const handleUpdate = () => updateTooltipPosition();
            window.addEventListener('scroll', handleUpdate, true);
            window.addEventListener('resize', handleUpdate);

            return () => {
                tooltipElement?.removeEventListener('mouseenter', onPortalEnter);
                tooltipElement?.removeEventListener('mouseleave', onPortalLeave);
                window.removeEventListener('scroll', handleUpdate, true);
                window.removeEventListener('resize', handleUpdate);
            };
        }
        if (!showTooltip && tooltipElement) {
            if (tooltipElement.parentNode) {
                tooltipElement.parentNode.removeChild(tooltipElement);
            }
            tooltipElement = null;
        }
        return undefined;
    });

    onDestroy(() => {
        clearHideTimer();
        if (tooltipElement?.parentNode) {
            tooltipElement.parentNode.removeChild(tooltipElement);
        }
    });
</script>

<span
    bind:this={triggerElement}
    class="comparison-value-tooltip-trigger inline-flex items-baseline {triggerClass}"
    role="group"
    aria-label="Compare values across companies"
    onmouseenter={() => {
        clearHideTimer();
        showTooltip = true;
    }}
    onmouseleave={() => scheduleHide()}
>
    {@render children()}
</span>

<style>
    :global(.metric-tooltip-comparison-portal) {
        position: fixed;
        transform: translate(-50%, calc(-100% - 8px));
        background: rgba(17, 24, 39, 0.95);
        color: #f3f4f6;
        padding: 0.5rem 0.65rem;
        border-radius: 6px;
        font-size: 0.8125rem;
        line-height: 1.3;
        white-space: normal;
        min-width: min(320px, 92vw);
        max-width: min(520px, 94vw);
        width: max-content;
        max-height: min(72vh, 400px);
        display: flex;
        flex-direction: column;
        z-index: 99999;
        pointer-events: auto;
        border: 1px solid rgba(96, 165, 250, 0.3);
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.5);
        opacity: 0;
        animation: comparisonTooltipFadeIn 0.2s ease-out forwards;
    }

    :global(.metric-tooltip-comparison-portal.metric-tooltip-portal-bottom) {
        transform: translate(-50%, 0);
        animation: comparisonTooltipFadeInBottom 0.2s ease-out forwards;
    }

    :global(.metric-tooltip-comparison-portal::after) {
        content: '';
        position: absolute;
        top: 100%;
        left: 50%;
        transform: translateX(-50%);
        width: 0;
        height: 0;
        border-left: 6px solid transparent;
        border-right: 6px solid transparent;
        border-top: 6px solid rgba(17, 24, 39, 0.95);
    }

    :global(.metric-tooltip-comparison-portal.metric-tooltip-portal-bottom::after) {
        top: auto;
        bottom: 100%;
        border-top: none;
        border-bottom: 6px solid rgba(17, 24, 39, 0.95);
    }

    @keyframes comparisonTooltipFadeIn {
        from {
            opacity: 0;
            transform: translate(-50%, calc(-100% - 4px));
        }
        to {
            opacity: 1;
            transform: translate(-50%, calc(-100% - 8px));
        }
    }

    @keyframes comparisonTooltipFadeInBottom {
        from {
            opacity: 0;
            transform: translate(-50%, -4px);
        }
        to {
            opacity: 1;
            transform: translate(-50%, 0);
        }
    }

    :global(.metric-tooltip-comparison-title) {
        font-weight: 600;
        margin-bottom: 0.35rem;
        padding-bottom: 0.25rem;
        border-bottom: 1px solid rgba(96, 165, 250, 0.25);
        color: #e5e7eb;
        flex-shrink: 0;
    }

    :global(.metric-tooltip-comparison-body) {
        flex: 1 1 auto;
        min-height: 0;
        overflow-y: auto;
        overflow-x: hidden;
    }

    :global(.metric-tooltip-comparison-row) {
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto;
        column-gap: 0.75rem;
        align-items: baseline;
        margin-top: 0.2rem;
    }

    :global(.metric-tooltip-comparison-row:first-child) {
        margin-top: 0;
    }

    :global(.metric-tooltip-comparison-row-name) {
        font-weight: 500;
        color: #d1d5db;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    :global(.metric-tooltip-comparison-row-value) {
        text-align: right;
        font-variant-numeric: tabular-nums;
        color: #9ca3af;
        white-space: nowrap;
        justify-self: end;
    }

    :global(.metric-tooltip-comparison-row--viewer .metric-tooltip-comparison-row-name) {
        font-weight: 700;
        color: rgb(147 197 253);
    }

    :global(.metric-tooltip-comparison-row--viewer .metric-tooltip-comparison-row-value) {
        color: #cbd5e1;
        font-weight: 600;
    }
</style>
