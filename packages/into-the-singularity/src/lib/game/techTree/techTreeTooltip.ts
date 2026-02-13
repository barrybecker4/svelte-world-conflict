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

export function buildTooltipContent(milestone: TechMilestone): HTMLDivElement {
    const root = document.createElement('div');
    root.className = 'tech-tree-tooltip-portal-inner';
    const nameEl = document.createElement('div');
    nameEl.className = 'text-sm font-semibold mb-1';
    nameEl.textContent = milestone.name;
    root.appendChild(nameEl);
    const descEl = document.createElement('div');
    descEl.className = 'text-xs text-gray-400 mb-2';
    descEl.textContent = milestone.description;
    root.appendChild(descEl);
    const meta = document.createElement('div');
    meta.className = 'text-xs';
    const cat = document.createElement('div');
    cat.className = 'mb-1';
    cat.innerHTML = '<span class="font-semibold">Category:</span> ';
    cat.appendChild(document.createTextNode(milestone.category));
    meta.appendChild(cat);
    const year = document.createElement('div');
    year.className = 'mb-1';
    year.innerHTML = '<span class="font-semibold">Expected Year:</span> ';
    year.appendChild(
        document.createTextNode(`${milestone.baseUnlockYear} ± ${milestone.variance}`)
    );
    meta.appendChild(year);
    if (milestone.effects.length > 0) {
        const effectsWrap = document.createElement('div');
        effectsWrap.className = 'mt-2';
        effectsWrap.innerHTML = '<span class="font-semibold">Effects:</span>';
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
    root.appendChild(meta);
    return root;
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
        let leftPx = centerX;
        let topPx = top;
        if (tr.left < VIEWPORT_PADDING) leftPx += VIEWPORT_PADDING - tr.left;
        if (tr.right > vw - VIEWPORT_PADDING) leftPx -= tr.right - (vw - VIEWPORT_PADDING);
        if (tr.top < VIEWPORT_PADDING) topPx += VIEWPORT_PADDING - tr.top;
        if (tr.bottom > vh - VIEWPORT_PADDING) topPx -= tr.bottom - (vh - VIEWPORT_PADDING);
        portalEl.style.left = `${leftPx}px`;
        portalEl.style.top = `${topPx}px`;
    });
}
