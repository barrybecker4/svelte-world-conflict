import type { Chart } from 'chart.js';
import type { TooltipModel } from 'chart.js';
import type { VerticalChartMarker } from '../../types';

const MARKER_ATTR = 'data-linechart-html-tooltip';

export function bumpPixelHeight(height: string, bump: number): string {
    const m = /^(\d+(?:\.\d+)?)px\s*$/i.exec(String(height).trim());
    if (m) return `${parseFloat(m[1]) + bump}px`;
    return height;
}

function escapeHtml(s: string): string {
    return s
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function swatchHtml(
    labelStyle: { borderColor?: unknown; backgroundColor?: unknown } | undefined,
    fallback: string
) {
    const border =
        labelStyle?.borderColor ?? labelStyle?.backgroundColor ?? fallback;
    const bg = escapeHtml(String(border));
    return `<span style="width:7px;height:7px;border-radius:1px;flex-shrink:0;background:${bg}"></span>`;
}

function buildTooltipInnerHtml(
    tooltip: TooltipModel<'line'>,
    markersAtIndex: VerticalChartMarker[]
): string {
    const titleLines = tooltip.title ?? [];
    let html = '';
    if (titleLines.length) {
        const titleBlock = titleLines.map((t) => escapeHtml(t)).join('<br/>');
        html += `<div style="font-weight:700;font-size:11px;color:#f8fafc;margin:0 0 2px 0;line-height:1.2">${titleBlock}</div>`;
    }
    const body = tooltip.body ?? [];
    for (let i = 0; i < body.length; i++) {
        const item = body[i];
        const lines = [...(item.before ?? []), ...(item.lines ?? []), ...(item.after ?? [])].filter(Boolean);
        if (!lines.length) continue;
        const color = String(tooltip.labelTextColors?.[i] ?? '#cbd5e1');
        const labCol = tooltip.labelColors?.[i];
        html += `<div style="display:flex;align-items:flex-start;gap:4px;margin:0;line-height:1.2;color:${escapeHtml(color)}">`;
        html += swatchHtml(labCol, color);
        html += `<span style="white-space:pre-wrap">${lines.map(escapeHtml).join(' ')}</span>`;
        html += `</div>`;
    }
    for (const m of markersAtIndex) {
        const c = escapeHtml(m.color);
        html += `<div style="color:${c};margin:1px 0 0 10px;line-height:1.2;font-size:10px">${escapeHtml(m.label)}</div>`;
    }
    return html;
}

export function createLineChartExternalTooltip(
    markers: VerticalChartMarker[]
): (ctx: { chart: Chart; tooltip: TooltipModel<'line'> }) => void {
    return ({ chart, tooltip }) => {
        const parent = chart.canvas.parentNode as HTMLElement | null;
        if (!parent || typeof document === 'undefined') return;

        let el = parent.querySelector<HTMLDivElement>(`[${MARKER_ATTR}]`);
        if (!el) {
            el = document.createElement('div');
            el.setAttribute(MARKER_ATTR, '1');
            el.className = 'line-chart-html-tooltip';
            el.style.cssText = [
                'position: absolute',
                'pointer-events: none',
                'z-index: 20',
                'opacity: 0',
                'visibility: hidden',
                'box-sizing: border-box',
                'max-width: min(280px, 92vw)',
                'padding: 4px 6px',
                'border-radius: 4px',
                'border: 1px solid #475569',
                'background: rgba(15, 23, 42, 0.95)',
                'font-size: 10px',
                'line-height: 1.2',
                'color: #cbd5e1'
            ].join(';');
            parent.appendChild(el);
        }

        if (tooltip.opacity === 0 || !tooltip.dataPoints?.length) {
            el.style.opacity = '0';
            el.style.visibility = 'hidden';
            el.style.marginLeft = '';
            el.style.marginTop = '';
            return;
        }

        const dataIndex = tooltip.dataPoints[0].dataIndex;
        const atIndex = markers.filter((m) => m.xIndex === dataIndex);
        el.innerHTML = buildTooltipInnerHtml(tooltip, atIndex);

        const canvas = chart.canvas;
        const rect = canvas.getBoundingClientRect();
        const scaleX = rect.width / canvas.width;
        const scaleY = rect.height / canvas.height;
        const cx = tooltip.caretX ?? tooltip.x;
        const cy = tooltip.caretY ?? tooltip.y;
        const left = cx * scaleX;
        const top = cy * scaleY;
        const caretGap = 8;
        el.style.marginLeft = '';
        el.style.marginTop = '';
        el.style.left = `${left}px`;
        el.style.top = `${top + caretGap}px`;
        el.style.transform = 'translateX(-50%)';
        el.style.opacity = '1';
        el.style.visibility = 'visible';

        void el.offsetHeight;
        const parentRect = parent.getBoundingClientRect();
        let tipRect = el.getBoundingClientRect();
        const margin = 2;
        if (tipRect.bottom > parentRect.bottom - margin) {
            el.style.top = `${top - caretGap}px`;
            el.style.transform = 'translateX(-50%) translateY(-100%)';
            void el.offsetHeight;
            tipRect = el.getBoundingClientRect();
        }
        if (tipRect.left < parentRect.left + margin) {
            el.style.marginLeft = `${parentRect.left + margin - tipRect.left}px`;
        } else if (tipRect.right > parentRect.right - margin) {
            el.style.marginLeft = `${parentRect.right - margin - tipRect.right}px`;
        }
    };
}

export function removeLineChartHtmlTooltip(parent: HTMLElement | null) {
    parent?.querySelector(`[${MARKER_ATTR}]`)?.remove();
}
