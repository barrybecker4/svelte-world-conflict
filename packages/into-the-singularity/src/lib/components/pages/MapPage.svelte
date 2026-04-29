<script lang="ts">
    import { onMount } from 'svelte';
    import { page } from '$app/stores';
    import type {
        Map as LeafletMap,
        LayerGroup as LeafletLayerGroup,
        CircleMarker as LeafletCircleMarker,
        Marker as LeafletMarker
    } from 'leaflet';
    import { gameState, macroState } from '$lib/stores/gameState';
    import { currencyMode } from '$lib/stores/currencyDisplay';
    import { loadGameCreator } from '$lib/client/stores/clientStorage';
    import { INDUSTRIES, LOCATIONS } from '$lib/game/constants';
    import {
        buildCompanyMapMarkers,
        formatIndustryBonusLine,
        type CompanyMapMarkerModel
    } from '$lib/game/map/buildCompanyMapMarkers';
    import type { Company } from '$lib/game/types/company/interfaces';
    import { formatCurrency as formatCurrencyUtil } from '$lib/utils/currencyFormatting';
    import { formatBitcoinAmountOrThrow } from '$lib/game/utils/currencyDisplay';

    let gameStateData = $derived($gameState);
    let macro = $derived($macroState);
    let mode = $derived($currencyMode);

    const gameId = $derived($page.params?.gameId ?? null);
    const playerId = $derived.by(() => {
        if (typeof window === 'undefined' || !gameId) return null;
        try {
            return loadGameCreator(gameId)?.playerId ?? null;
        } catch {
            return null;
        }
    });

    const companiesList = $derived.by((): Company[] => {
        if (!gameStateData?.companies) return [];
        const m = gameStateData.companies;
        return m instanceof Map ? Array.from(m.values()) : Object.values(m);
    });

    const markers = $derived.by(() =>
        buildCompanyMapMarkers({
            companies: companiesList,
            locations: LOCATIONS,
            playerId
        })
    );
    const industryPresence = $derived.by(() => {
        const counts = new Map<string, number>();
        for (const company of companiesList) {
            const key = company.industry;
            counts.set(key, (counts.get(key) ?? 0) + 1);
        }
        return Array.from(counts.entries())
            .map(([industry, count]) => ({
                industry,
                label: INDUSTRIES[industry as keyof typeof INDUSTRIES]?.name ?? industry,
                count
            }))
            .sort((a, b) => b.count - a.count);
    });

    let formatCurrency = $derived((amount: number | null | undefined) =>
        formatCurrencyUtil(amount, macro, mode)
    );

    function escapeHtml(s: string): string {
        return s
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function formatNetWorthDisplay(m: CompanyMapMarkerModel): string {
        if (!macro) return String(m.netWorth ?? 0);
        if (macro.monetaryStandard === 'bitcoin') {
            return formatBitcoinAmountOrThrow(m.netWorth ?? 0, macro, 'Net worth');
        }
        return formatCurrency(m.netWorth);
    }

    function statusLabel(status: CompanyMapMarkerModel['status'], isBankrupt: boolean): string {
        if (isBankrupt) return 'Bankrupt';
        if (status === 'acquired') return 'Acquired';
        return 'Active';
    }

    function buildTooltipHtml(m: CompanyMapMarkerModel): string {
        const industryName = INDUSTRIES[m.industry]?.name ?? m.industry;
        const bonusLines = m.industryBonuses
            .map((b) => `${formatIndustryBonusLine(b.key)}: +${(b.bonus * 100).toFixed(0)}%`)
            .join('<br/>');
        return [
            `<div class="company-map-tip-title">${escapeHtml(m.name)}</div>`,
            `<div class="company-map-tip-muted">${escapeHtml(statusLabel(m.status, m.isBankrupt))} · ${escapeHtml(industryName)}</div>`,
            `<div class="company-map-tip-line">Net worth: ${escapeHtml(formatNetWorthDisplay(m))}</div>`,
            `<div class="company-map-tip-muted company-map-tip-line">${escapeHtml(m.locationName)}</div>`,
            '<hr class="company-map-tip-hr" />',
            `<div class="company-map-tip-line">Regulatory friction: ${(m.regulatoryFriction * 100).toFixed(0)}%</div>`,
            `<div class="company-map-tip-line">Cost multiplier: ${m.costMultiplier.toFixed(2)}×</div>`,
            `<div class="company-map-tip-line">Talent pool: ${m.talentMultiplier.toFixed(2)}×</div>`,
            `<div class="company-map-tip-line">Tax rate: ${(m.taxRate * 100).toFixed(0)}%</div>`,
            `<div class="company-map-tip-line">Revenue multiplier: ${m.revenueMultiplier.toFixed(2)}×</div>`,
            bonusLines ? `<div class="company-map-tip-bonus company-map-tip-line">${bonusLines}</div>` : ''
        ]
            .filter(Boolean)
            .join('');
    }

    function markerVisualFingerprint(row: CompanyMapMarkerModel, tooltipHtml: string): string {
        return [
            tooltipHtml,
            row.lat,
            row.lng,
            row.radiusPx,
            row.fillColor,
            row.fillOpacity,
            row.strokeColor,
            row.strokeWeight,
            row.dashArray ?? '',
            row.labelOffsetXPx,
            row.labelOffsetYPx,
            row.name,
            row.isBankrupt ? '1' : '0'
        ].join('\x1f');
    }

    const circleByCompanyId = new Map<string, LeafletCircleMarker>();
    const labelByCompanyId = new Map<string, LeafletMarker>();
    const lastMarkerFingerprintById = new Map<string, string>();
    let openTooltipCompanyId: string | null = null;

    type LeafletNs = typeof import('leaflet');

    let mapContainer: HTMLDivElement | undefined = $state();
    let mapInstance = $state<LeafletMap | null>(null);
    let markersLayer = $state<LeafletLayerGroup | null>(null);
    let leafletApi = $state<LeafletNs | null>(null);
    let resizeObserver: ResizeObserver | null = null;
    let hasFitMarkersForGame = $state(false);
    let lastGameIdForFit: string | null = null;

    /** Pixels from map top/bottom — flip tooltip to stay inside viewport */
    const TOOLTIP_EDGE_PX = 180;

    function tooltipDirectionForMarker(
        L: LeafletNs,
        map: LeafletMap,
        lat: number,
        lng: number
    ): 'top' | 'bottom' {
        const pt = map.latLngToContainerPoint(L.latLng(lat, lng));
        const h = map.getSize().y;
        if (pt.y < TOOLTIP_EDGE_PX) return 'bottom';
        if (pt.y > h - TOOLTIP_EDGE_PX) return 'top';
        return 'top';
    }

    function clearAllCompanyMapLayers(layer: LeafletLayerGroup): void {
        for (const cm of circleByCompanyId.values()) {
            layer.removeLayer(cm);
        }
        circleByCompanyId.clear();
        for (const lm of labelByCompanyId.values()) {
            layer.removeLayer(lm);
        }
        labelByCompanyId.clear();
        lastMarkerFingerprintById.clear();
        openTooltipCompanyId = null;
    }

    function syncLeafletMarkers(
        L: LeafletNs,
        m: LeafletMap,
        layer: LeafletLayerGroup,
        rows: CompanyMapMarkerModel[],
        options: { fitBounds: boolean }
    ) {
        if (gameId !== lastGameIdForFit) {
            lastGameIdForFit = gameId;
            hasFitMarkersForGame = false;
            clearAllCompanyMapLayers(layer);
        }

        const nextIds = new Set(rows.map((r) => r.companyId));
        for (const id of [...circleByCompanyId.keys()]) {
            if (!nextIds.has(id)) {
                const cm = circleByCompanyId.get(id);
                if (cm) layer.removeLayer(cm);
                circleByCompanyId.delete(id);
                lastMarkerFingerprintById.delete(id);
                lastMarkerFingerprintById.delete(`${id}__label`);
                if (openTooltipCompanyId === id) openTooltipCompanyId = null;
            }
        }
        for (const id of [...labelByCompanyId.keys()]) {
            if (!nextIds.has(id)) {
                const lm = labelByCompanyId.get(id);
                if (lm) layer.removeLayer(lm);
                labelByCompanyId.delete(id);
            }
        }

        if (rows.length === 0) return;

        const latLngs: [number, number][] = rows.map((r) => [r.lat, r.lng]);

        const circlesBottomToTop = [...rows].sort((a, b) => {
            const d = b.radiusPx - a.radiusPx;
            return d !== 0 ? d : a.companyId.localeCompare(b.companyId);
        });

        for (const row of circlesBottomToTop) {
            const id = row.companyId;
            const tooltipHtml = buildTooltipHtml(row);
            const fp = markerVisualFingerprint(row, tooltipHtml);
            let cm = circleByCompanyId.get(id);

            if (!cm) {
                cm = L.circleMarker([row.lat, row.lng], {
                    radius: row.radiusPx,
                    fillColor: row.fillColor,
                    fillOpacity: row.fillOpacity,
                    color: row.strokeColor,
                    weight: row.strokeWeight,
                    dashArray: row.dashArray
                });
                const initialDir = tooltipDirectionForMarker(L, m, row.lat, row.lng);
                cm.bindTooltip(tooltipHtml, {
                    sticky: false,
                    direction: initialDir,
                    opacity: 0.98,
                    className: 'company-map-tooltip-wrap'
                });
                cm.on('tooltipopen', () => {
                    openTooltipCompanyId = id;
                    const tip = cm!.getTooltip();
                    if (!tip) return;
                    tip.options.direction = tooltipDirectionForMarker(L, m, row.lat, row.lng);
                    tip.update();
                });
                cm.on('tooltipclose', () => {
                    if (openTooltipCompanyId === id) openTooltipCompanyId = null;
                });
                layer.addLayer(cm);
                circleByCompanyId.set(id, cm);
                lastMarkerFingerprintById.set(id, fp);
            } else if (lastMarkerFingerprintById.get(id) !== fp) {
                cm.setLatLng([row.lat, row.lng]);
                cm.setStyle({
                    radius: row.radiusPx,
                    fillColor: row.fillColor,
                    fillOpacity: row.fillOpacity,
                    color: row.strokeColor,
                    weight: row.strokeWeight,
                    dashArray: row.dashArray
                });
                cm.setTooltipContent(tooltipHtml);
                const tip = cm.getTooltip();
                if (tip) {
                    tip.options.direction = tooltipDirectionForMarker(L, m, row.lat, row.lng);
                    tip.update();
                }
                lastMarkerFingerprintById.set(id, fp);
            }
        }

        for (const row of rows) {
            const id = row.companyId;
            const tooltipHtml = buildTooltipHtml(row);
            const fp = markerVisualFingerprint(row, tooltipHtml);
            const ox = row.labelOffsetXPx;
            const oy = row.labelOffsetYPx;
            const labelHtml = `<div class="company-map-label-root">
                    <div class="company-map-label-outer" style="left:${ox}px;top:${oy}px">
                    <span class="${row.isBankrupt ? 'company-map-name company-map-name--bankrupt' : 'company-map-name'}">${escapeHtml(row.name)}</span>
                    </div>
                </div>`;

            let lm = labelByCompanyId.get(id);
            const labelFp = `${fp}\x1flabel`;
            const prevLabelFp = lastMarkerFingerprintById.get(`${id}__label`);

            if (!lm) {
                const icon = L.divIcon({
                    className: 'company-map-label-icon',
                    html: labelHtml,
                    iconSize: [1, 1],
                    iconAnchor: [0, 0]
                });
                lm = L.marker([row.lat, row.lng], {
                    icon,
                    interactive: false,
                    zIndexOffset: 400
                });
                layer.addLayer(lm);
                labelByCompanyId.set(id, lm);
                lastMarkerFingerprintById.set(`${id}__label`, labelFp);
            } else if (prevLabelFp !== labelFp) {
                lm.setLatLng([row.lat, row.lng]);
                lm.setIcon(
                    L.divIcon({
                        className: 'company-map-label-icon',
                        html: labelHtml,
                        iconSize: [1, 1],
                        iconAnchor: [0, 0]
                    })
                );
                lastMarkerFingerprintById.set(`${id}__label`, labelFp);
            }
        }

        for (const row of circlesBottomToTop) {
            circleByCompanyId.get(row.companyId)?.bringToFront();
        }

        const b = L.latLngBounds(latLngs);
        const shouldFit =
            b.isValid() && (options.fitBounds || (!hasFitMarkersForGame && rows.length > 0));
        if (shouldFit) {
            m.fitBounds(b, { padding: [48, 48], maxZoom: 5, animate: false });
            hasFitMarkersForGame = true;
        }
    }

    onMount(() => {
        if (!mapContainer) return;

        let cancelled = false;
        let mountedMap: LeafletMap | null = null;

        void (async () => {
            const L = await import('leaflet');
            await import('leaflet/dist/leaflet.css');
            if (cancelled || !mapContainer) return;

            const map = L.map(mapContainer, {
                worldCopyJump: true,
                minZoom: 2,
                maxZoom: 12
            }).setView([20, 0], 2);

            map.setMaxBounds(L.latLngBounds(L.latLng(-85, -180), L.latLng(85, 180)));

            L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
                attribution:
                    '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
                subdomains: 'abcd',
                maxZoom: 20,
                noWrap: true
            }).addTo(map);

            const layer = L.layerGroup().addTo(map);
            if (cancelled) {
                map.remove();
                return;
            }

            mountedMap = map;
            mapInstance = map;
            markersLayer = layer;
            leafletApi = L;

            resizeObserver = new ResizeObserver(() => {
                mountedMap?.invalidateSize({ animate: false });
            });
            resizeObserver.observe(mapContainer);

            syncLeafletMarkers(L, map, layer, markers, { fitBounds: true });
        })();

        return () => {
            cancelled = true;
            resizeObserver?.disconnect();
            resizeObserver = null;
            const lg = markersLayer;
            if (lg) clearAllCompanyMapLayers(lg);
            mountedMap?.remove();
            mountedMap = null;
            mapInstance = null;
            markersLayer = null;
            leafletApi = null;
        };
    });

    $effect(() => {
        const L = leafletApi;
        const m = mapInstance;
        const lg = markersLayer;
        const data = markers;
        if (!L || !m || !lg) return;
        syncLeafletMarkers(L, m, lg, data, { fitBounds: false });
    });
</script>

<div class="map-page-root flex h-full min-h-0 min-w-0 flex-1 flex-col gap-2 overflow-hidden">
    <h1 class="relative z-10 shrink-0 text-xl font-semibold text-slate-100">Map</h1>
    <p class="relative z-10 max-w-2xl shrink-0 text-sm text-slate-400">
        Companies are shown at their headquarters. Circle size reflects net worth (square-root scale). Your company
        uses the highlight color; acquired companies match their owner. Bankrupt companies use a dashed, muted style.
    </p>
    <div class="relative z-10 flex flex-wrap items-center gap-2 text-xs">
        <span class="rounded border border-emerald-500/40 bg-emerald-500/15 px-2 py-1 text-emerald-200">Active</span>
        <span class="rounded border border-sky-500/40 bg-sky-500/15 px-2 py-1 text-sky-200">Acquired</span>
        <span class="rounded border border-zinc-500/40 bg-zinc-500/15 px-2 py-1 text-zinc-200">Bankrupt</span>
        {#each industryPresence.slice(0, 5) as presence (presence.industry)}
            <span class="rounded border border-slate-600 bg-slate-800/70 px-2 py-1 text-slate-200">
                {presence.label}: {presence.count}
            </span>
        {/each}
    </div>
    <div
        bind:this={mapContainer}
        class="map-leaflet-container relative z-0 min-h-0 w-full min-w-0 flex-1 overflow-hidden rounded-lg border border-zinc-800 bg-black"
        role="application"
        aria-label="World map of companies"
    ></div>
</div>

<style>
    /* Same element has both classes; descendant selector .map-leaflet-container .leaflet-container did not match */
    :global(.map-leaflet-container.leaflet-container) {
        font-family: inherit;
        height: 100%;
        min-height: 0;
        width: 100%;
        border-radius: 0.5rem;
        background: #000 !important;
        /* Clip transformed panes; overflow:visible let the map paint over the heading above */
        overflow: hidden;
    }

    /* Leaflet wraps HTML in .leaflet-tooltip-content and applies default gray text */
    :global(.leaflet-tooltip.company-map-tooltip-wrap),
    :global(.leaflet-tooltip.company-map-tooltip-wrap .leaflet-tooltip-content) {
        color: #e4e4e7 !important;
        background: #18181b !important;
        border: 1px solid #52525b !important;
        border-radius: 0.375rem;
        box-shadow: 0 8px 24px rgb(0 0 0 / 0.45);
    }

    :global(.leaflet-tooltip.company-map-tooltip-wrap) {
        max-width: 280px;
        padding: 0.5rem 0.65rem;
        font-size: 0.75rem;
        line-height: 1.35;
    }

    :global(.leaflet-tooltip.company-map-tooltip-wrap .leaflet-tooltip-content),
    :global(.leaflet-tooltip.company-map-tooltip-wrap .leaflet-tooltip-content *) {
        color: inherit !important;
    }

    :global(.leaflet-tooltip.company-map-tooltip-wrap .company-map-tip-title) {
        font-weight: 600;
        color: #fafafa !important;
        margin-bottom: 0.15rem;
    }

    :global(.leaflet-tooltip.company-map-tooltip-wrap .company-map-tip-muted) {
        color: #d4d4d8 !important;
        font-size: 0.7rem;
    }

    :global(.leaflet-tooltip.company-map-tooltip-wrap .company-map-tip-line) {
        color: #e4e4e7 !important;
    }

    :global(.leaflet-tooltip.company-map-tooltip-wrap .company-map-tip-hr) {
        border: none;
        border-top: 1px solid #52525b;
        margin: 0.35rem 0;
    }

    :global(.leaflet-tooltip.company-map-tooltip-wrap .company-map-tip-bonus) {
        margin-top: 0.25rem;
        color: #e4e4e7 !important;
    }

    :global(.company-map-label-icon),
    :global(.company-map-label-icon.leaflet-div-icon) {
        background: none !important;
        border: none !important;
        overflow: visible !important;
    }

    :global(.company-map-label-root) {
        position: relative;
        width: 0;
        height: 0;
        overflow: visible;
    }

    :global(.company-map-label-outer) {
        position: absolute;
        transform: translate(-50%, -50%);
        width: 120px;
        text-align: center;
        line-height: 1.12;
        background: none !important;
        border: none !important;
        pointer-events: none;
    }

    :global(.company-map-name) {
        display: block;
        width: 100%;
        max-width: 120px;
        margin: 0 auto;
        text-align: center;
        font-size: 0.65rem;
        font-weight: 600;
        color: #f4f4f5;
        text-shadow:
            0 0 4px #000,
            0 1px 2px #000;
        pointer-events: none;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }

    :global(.company-map-name--bankrupt) {
        color: #a1a1aa;
        text-decoration: line-through;
        text-decoration-color: #71717a;
    }

    :global(.map-leaflet-container .leaflet-control-attribution) {
        font-size: 0.65rem;
        max-width: 100%;
        background: rgb(24 24 27 / 0.85) !important;
        color: #a1a1aa !important;
    }

    :global(.map-leaflet-container .leaflet-control-attribution a) {
        color: #86efac !important;
    }
</style>
