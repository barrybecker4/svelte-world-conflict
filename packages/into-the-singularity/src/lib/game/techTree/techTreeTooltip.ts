import { getStaticImagePath } from '../utils/imagePaths';
import type { TechEffect, TechMilestone } from './techTreeMilestones';

const TOOLTIP_GAP = 8;
const VIEWPORT_PADDING = 8;

export function formatEffectText(effect: TechEffect): string {
    if (effect.type === 'tam_multiply') return `${effect.target} TAM ×${effect.factor}`;
    if (effect.type === 'tam_collapse') return `${effect.target} TAM collapse`;
    if (effect.type === 'unlock_capability') return `Unlock: ${effect.capability}`;
    if (effect.type === 'macro_change') return `${effect.macroField}: ${effect.macroValue}`;
    return '';
}

function appendLabeledTextRow(parent: HTMLElement, label: string, value: string): void {
    const row = document.createElement('div');
    row.className = 'mb-1';
    const labelSpan = document.createElement('span');
    labelSpan.className = 'font-semibold';
    labelSpan.textContent = label;
    row.appendChild(labelSpan);
    row.appendChild(document.createTextNode(` ${value}`));
    parent.appendChild(row);
}

export function buildTooltipContent(milestone: TechMilestone): HTMLDivElement {
    const root = document.createElement('div');
    root.className =
        'tech-tree-tooltip-portal-inner flex flex-col gap-3 sm:flex-row sm:items-start sm:gap-3';

    const textCol = document.createElement('div');
    textCol.className = 'min-w-0 flex-1';

    const nameEl = document.createElement('div');
    nameEl.className = 'text-sm font-semibold mb-1';
    nameEl.textContent = milestone.name;
    textCol.appendChild(nameEl);
    const descEl = document.createElement('div');
    descEl.className = 'text-xs text-gray-400 mb-2';
    descEl.textContent = milestone.description;
    textCol.appendChild(descEl);
    const meta = document.createElement('div');
    meta.className = 'text-xs';
    appendLabeledTextRow(meta, 'Category:', milestone.category);
    appendLabeledTextRow(meta, 'Expected Year:', `${milestone.baseUnlockYear} ± ${milestone.variance}`);
    if (milestone.effects.length > 0) {
        const effectsWrap = document.createElement('div');
        effectsWrap.className = 'mt-2';
        const effectsLabel = document.createElement('span');
        effectsLabel.className = 'font-semibold';
        effectsLabel.textContent = 'Effects:';
        effectsWrap.appendChild(effectsLabel);
        const ul = document.createElement('ul');
        ul.className = 'list-disc list-inside mt-1 space-y-0.5';
        for (const effect of milestone.effects) {
            const li = document.createElement('li');
            li.className = 'text-xs';
            li.textContent = formatEffectText(effect);
            ul.appendChild(li);
        }
        effectsWrap.appendChild(ul);
        meta.appendChild(effectsWrap);
    }
    textCol.appendChild(meta);
    root.appendChild(textCol);

    const img = document.createElement('img');
    img.className =
        'tech-tree-tooltip-milestone-img h-[200px] w-full max-w-[300px] flex-shrink-0 rounded border border-gray-600 object-cover sm:w-[300px]';
    img.src = getStaticImagePath('events/tech', milestone.id);
    img.alt = milestone.name;
    img.decoding = 'async';
    root.appendChild(img);

    return root;
}

export function clampTooltipPosition(
    centerX: number,
    top: number,
    tooltipRect: DOMRectReadOnly,
    viewportWidth: number,
    viewportHeight: number
): { leftPx: number; topPx: number } {
    let leftPx = centerX;
    let topPx = top;
    if (tooltipRect.left < VIEWPORT_PADDING) leftPx += VIEWPORT_PADDING - tooltipRect.left;
    if (tooltipRect.right > viewportWidth - VIEWPORT_PADDING) {
        leftPx -= tooltipRect.right - (viewportWidth - VIEWPORT_PADDING);
    }
    if (tooltipRect.top < VIEWPORT_PADDING) topPx += VIEWPORT_PADDING - tooltipRect.top;
    if (tooltipRect.bottom > viewportHeight - VIEWPORT_PADDING) {
        topPx -= tooltipRect.bottom - (viewportHeight - VIEWPORT_PADDING);
    }
    return { leftPx, topPx };
}

export function positionTooltip(portalEl: HTMLElement, triggerEl: HTMLElement): void {
    const rect = triggerEl.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const top = rect.top - TOOLTIP_GAP;
    portalEl.style.left = `${centerX}px`;
    portalEl.style.top = `${top}px`;
    portalEl.style.transform = 'translate(-50%, -100%)';
    requestAnimationFrame(() => {
        const tr = portalEl.getBoundingClientRect();
        const vw = typeof window !== 'undefined' ? window.innerWidth : 0;
        const vh = typeof window !== 'undefined' ? window.innerHeight : 0;
        const { leftPx, topPx } = clampTooltipPosition(centerX, top, tr, vw, vh);
        portalEl.style.left = `${leftPx}px`;
        portalEl.style.top = `${topPx}px`;
    });
}
