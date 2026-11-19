<script lang="ts">
    import { onMount, tick } from 'svelte';
    import { page } from '$app/stores';
    import type {
        Map as LeafletMap,
        LayerGroup as LeafletLayerGroup,
        CircleMarker as LeafletCircleMarker,
        Marker as LeafletMarker
    } from 'leaflet';
    import { gameState, macroState } from '#lib/stores/gameState.js';
    import { currencyMode } from '#lib/stores/currencyDisplay.js';
    import { loadGameCreator } from '#lib/client/stores/clientStorage.js';
    import { INDUSTRIES, LOCATIONS } from '#lib/game/constants/index.js';
    import {
        buildCompanyMapMarkers,
        formatIndustryBonusLine,
        MAP_MARKER_R_MIN_PX,
        type CompanyMapMarkerModel
    } from '#lib/game/map/buildCompanyMapMarkers.js';
    import {
        DONUT_PADDING_PX,
        LOCATION_ATTRIBUTES,
        buildDonutSvg,
        donutOuterRadiusFromInnerPx,
        formatAttributeValue,
        goodness01,
        type LocationAttributeId
    } from '#lib/game/map/locationAttributeViz.js';
    import type { Company } from '#lib/game/types/company/interfaces.js';
    import { formatCurrency as formatCurrencyUtil } from '#lib/utils/currencyFormatting.js';
    import { formatBitcoinAmountOrThrow } from '#lib/game/utils/currencyDisplay.js';
    import { getCompanyList } from '#lib/game/utils/companyUtils.js';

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

    const companiesList = $derived<Company[]>(getCompanyList(gameStateData?.companies));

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

    let formatCurrency = $derived((amount: number | null | undefined) => formatCurrencyUtil(amount, macro, mode));
    let selectedAttributes = $state<LocationAttributeId[]>([]);

    function escapeHtml(s: string): string {
        return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    function formatNetWorthDisplay(m: CompanyMapMarkerModel): string {
        if (!macro) return String(m.netWorth ?? 0);
        if (macro.monetaryStandard === 'bitcoin') {
            return formatBitcoinAmountOrThrow(m.netWorth ?? 0, macro, 'Net worth', 'none');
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
            .map(b => `${formatIndustryBonusLine(b.key)}: +${(b.bonus * 100).toFixed(0)}%`)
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

    function donutVisualFingerprint(
        row: CompanyMapMarkerModel,
        anchorLat: number,
        anchorLng: number,
        donutRadiusPx: number
    ): string {
        const attrsFp = selectedAttributes.map(id => `${id}:${goodness01(row, id).toFixed(3)}`).join('|');
        return [anchorLat, anchorLng, donutRadiusPx, selectedAttributes.join(','), attrsFp, row.locationName].join(
            '\x1f'
        );
    }

    function buildDonutTooltipHtml(row: CompanyMapMarkerModel): string {
        if (selectedAttributes.length === 0) return '';
        const lines = selectedAttributes
            .map(attrId => {
                const config = LOCATION_ATTRIBUTES.find(a => a.id === attrId);
                if (!config) return '';
                const val = formatAttributeValue(row, attrId);
                return `<div class="company-map-tip-line">${escapeHtml(config.label)}: ${escapeHtml(val)}</div>`;
            })
            .filter(Boolean)
            .join('');
        return [
            `<div class="company-map-tip-title">${escapeHtml(row.name)} · Attribute Lens</div>`,
            `<div class="company-map-tip-muted company-map-tip-line">${escapeHtml(row.locationName)}</div>`,
            '<hr class="company-map-tip-hr" />',
            lines
        ].join('');
    }

    function toggleAttributeSelection(attrId: LocationAttributeId, checked: boolean): void {
        if (checked) {
            if (!selectedAttributes.includes(attrId)) {
                selectedAttributes = [...selectedAttributes, attrId];
            }
            return;
        }
        selectedAttributes = selectedAttributes.filter(id => id !== attrId);
    }

    const circleByCompanyId = new Map<string, LeafletCircleMarker>();
    const labelByCompanyId = new Map<string, LeafletMarker>();
    const donutByLocationId = new Map<string, LeafletMarker>();
    const lastMarkerFingerprintById = new Map<string, string>();
    let openTooltipCompanyId: string | null = null;

    function reflowPinnedLatLngLayers(): void {
        for (const cm of circleByCompanyId.values()) {
            cm.setLatLng(cm.getLatLng());
        }
        for (const lm of labelByCompanyId.values()) {
            lm.setLatLng(lm.getLatLng());
        }
        for (const dm of donutByLocationId.values()) {
            dm.setLatLng(dm.getLatLng());
        }
    }

    type LeafletNs = typeof import('leaflet');

    /** Keeps attribute donuts wearable on screen — `latLng→px` bugs or world-copy glitches can't blow icons to fullscreen. */
    const MAP_DONUT_MAX_INNER_RADIUS_PX = 52;
    const MAP_READY_MIN_WIDTH_PX = 240;
    const MAP_READY_MIN_HEIGHT_PX = 160;

    function hasUsableMapViewport(m: LeafletMap): boolean {
        const sz = m.getSize();
        return sz.x >= MAP_READY_MIN_WIDTH_PX && sz.y >= MAP_READY_MIN_HEIGHT_PX;
    }

    function donutInnerRadiusClampPx(m: LeafletMap, rawInnerRounded: number, floorFromMarkerR: number): number {
        const sz = m.getSize();
        const shortest = Math.min(Number.isFinite(sz.x) ? sz.x : 0, Number.isFinite(sz.y) ? sz.y : 0);
        let cap =
            shortest >= 96
                ? Math.floor(Math.min(MAP_DONUT_MAX_INNER_RADIUS_PX, shortest * 0.11))
                : MAP_DONUT_MAX_INNER_RADIUS_PX;
        cap = Math.max(cap, floorFromMarkerR);
        const floored = Math.max(floorFromMarkerR, Math.ceil(rawInnerRounded));
        return Math.min(floored, cap);
    }

    /** Shortest planar distance in Leaflet overlay space (avoids world-copy unwrap turning same-city jitter into ocean-spanning chords). */
    function planarLatLngSeparationPx(
        L: LeafletNs,
        mapp: LeafletMap,
        a: { lat: number; lng: number },
        b: { lat: number; lng: number }
    ): number {
        const pa = mapp.latLngToLayerPoint(L.latLng(a.lat, a.lng));
        const pb = mapp.latLngToLayerPoint(L.latLng(b.lat, b.lng));
        return pa.distanceTo(pb);
    }

    let mapContainer: HTMLDivElement | undefined = $state();
    let mapInstance = $state<LeafletMap | null>(null);
    let markersLayer = $state<LeafletLayerGroup | null>(null);
    let leafletApi = $state<LeafletNs | null>(null);
    let resizeObserver: ResizeObserver | null = null;
    /** One automatic fitBounds per loaded game session; avoids async `sync(..., forceFit)` clobbering user zoom. */
    let didInitialMarkerFitBounds = $state(false);
    let lastGameIdForFit: string | null = null;
    /** Once the user starts panning/zooming, never auto-fit for this game session. */
    let userInteractedWithMap = $state(false);

    /** Pixels from map top/bottom — flip tooltip to stay inside viewport */
    const TOOLTIP_EDGE_PX = 180;

    function tooltipDirectionForMarker(L: LeafletNs, map: LeafletMap, lat: number, lng: number): 'top' | 'bottom' {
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
        for (const dm of donutByLocationId.values()) {
            layer.removeLayer(dm);
        }
        donutByLocationId.clear();
        lastMarkerFingerprintById.clear();
        openTooltipCompanyId = null;
    }

    function syncLeafletMarkers(
        L: LeafletNs,
        m: LeafletMap,
        layer: LeafletLayerGroup,
        rows: CompanyMapMarkerModel[],
        options: { forceFitBounds?: boolean } = {}
    ) {
        if (gameId !== lastGameIdForFit) {
            lastGameIdForFit = gameId;
            didInitialMarkerFitBounds = false;
            userInteractedWithMap = false;
            clearAllCompanyMapLayers(layer);
        }

        const nextIds = new Set(rows.map(r => r.companyId));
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

        m.invalidateSize({ animate: false });
        if (!hasUsableMapViewport(m)) return;

        const latLngs: [number, number][] = rows.map(r => [r.lat, r.lng]);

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

        const b = L.latLngBounds(latLngs);
        const shouldFitOnce =
            b.isValid() &&
            rows.length > 0 &&
            !didInitialMarkerFitBounds &&
            !userInteractedWithMap &&
            hasUsableMapViewport(m);
        const shouldFitForced = b.isValid() && options.forceFitBounds === true;
        if (shouldFitOnce || shouldFitForced) {
            m.fitBounds(b, { padding: [48, 48], maxZoom: 5, animate: false });
            didInitialMarkerFitBounds = true;
            m.invalidateSize({ animate: false });
        }

        const rowsByLocation = new Map<string, CompanyMapMarkerModel[]>();
        for (const row of rows) {
            const list = rowsByLocation.get(row.locationKey) ?? [];
            list.push(row);
            rowsByLocation.set(row.locationKey, list);
        }

        const nextLocationIds = new Set(rowsByLocation.keys());
        for (const locationId of [...donutByLocationId.keys()]) {
            if (!nextLocationIds.has(locationId) || selectedAttributes.length === 0) {
                const dm = donutByLocationId.get(locationId);
                if (dm) layer.removeLayer(dm);
                donutByLocationId.delete(locationId);
                lastMarkerFingerprintById.delete(`${locationId}__donut`);
            }
        }

        if (selectedAttributes.length > 0) {
            const sz = m.getSize();
            if (sz.x >= 48 && sz.y >= 48) {
                for (const [locationId, locationRows] of rowsByLocation) {
                    const representative = locationRows[0];
                    if (!representative) continue;
                    const locationCfg = LOCATIONS[representative.locationKey];
                    const anchorLat = locationCfg?.latitude ?? representative.lat;
                    const anchorLng = locationCfg?.longitude ?? representative.lng;
                    const anchorLL = { lat: anchorLat, lng: anchorLng };
                    const maxCircleR = locationRows.reduce(
                        (mx, row) => Math.max(mx, row.radiusPx),
                        MAP_MARKER_R_MIN_PX
                    );
                    const markerFloor = Math.ceil(maxCircleR + DONUT_PADDING_PX);
                    const requiredInnerR = locationRows.reduce((acc, cur) => {
                        const sep = planarLatLngSeparationPx(L, m, anchorLL, { lat: cur.lat, lng: cur.lng });
                        const companyExtent = sep + cur.radiusPx + DONUT_PADDING_PX;
                        return Math.max(acc, companyExtent);
                    }, markerFloor);
                    const donutInnerR = donutInnerRadiusClampPx(m, requiredInnerR, markerFloor);
                    const donutRadiusPx = donutOuterRadiusFromInnerPx(donutInnerR);
                    const svg = buildDonutSvg(representative, selectedAttributes, donutInnerR);
                    const donutTooltipHtml = buildDonutTooltipHtml(representative);
                    const donutFp = donutVisualFingerprint(representative, anchorLat, anchorLng, donutRadiusPx);
                    const prevDonutFp = lastMarkerFingerprintById.get(`${locationId}__donut`);
                    let dm = donutByLocationId.get(locationId);

                    if (!dm) {
                        const icon = L.divIcon({
                            className: 'map-attribute-donut-icon',
                            html: svg,
                            iconSize: [donutRadiusPx * 2, donutRadiusPx * 2],
                            iconAnchor: [donutRadiusPx, donutRadiusPx]
                        });
                        dm = L.marker([anchorLat, anchorLng], {
                            icon,
                            pane: 'attributeDonutPane'
                        });
                        dm.bindTooltip(donutTooltipHtml, {
                            sticky: false,
                            direction: tooltipDirectionForMarker(L, m, anchorLat, anchorLng),
                            opacity: 0.98,
                            className: 'company-map-tooltip-wrap'
                        });
                        layer.addLayer(dm);
                        donutByLocationId.set(locationId, dm);
                        lastMarkerFingerprintById.set(`${locationId}__donut`, donutFp);
                    } else if (prevDonutFp !== donutFp) {
                        dm.setLatLng([anchorLat, anchorLng]);
                        dm.setIcon(
                            L.divIcon({
                                className: 'map-attribute-donut-icon',
                                html: svg,
                                iconSize: [donutRadiusPx * 2, donutRadiusPx * 2],
                                iconAnchor: [donutRadiusPx, donutRadiusPx]
                            })
                        );
                        dm.setTooltipContent(donutTooltipHtml);
                        const tip = dm.getTooltip();
                        if (tip) {
                            tip.options.direction = tooltipDirectionForMarker(L, m, anchorLat, anchorLng);
                            tip.update();
                        }
                        lastMarkerFingerprintById.set(`${locationId}__donut`, donutFp);
                    }
                }
            } else {
                for (const locationId of [...donutByLocationId.keys()]) {
                    const dm = donutByLocationId.get(locationId);
                    if (dm) layer.removeLayer(dm);
                    donutByLocationId.delete(locationId);
                    lastMarkerFingerprintById.delete(`${locationId}__donut`);
                }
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
    }

    /**
     * A CARTO key restricted to a public host cannot also allow localhost, and those
     * requests 403. Local dev uses Esri's dark canvas. ArcGIS tile order is {z}/{y}/{x}.
     */
    function basemapTilesForHost(hostname: string): { url: string; attribution: string } {
        const localHost =
            hostname === 'localhost' ||
            hostname === '127.0.0.1' ||
            hostname === '::1' ||
            hostname === '[::1]' ||
            hostname.endsWith('.localhost');
        if (localHost) {
            return {
                url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
                attribution:
                    '&copy; Esri, HERE, Garmin, &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, and the GIS user community'
            };
        }

        const cartoBasemapUrl = 'https://basemaps.cartocdn.com/rastertiles/dark_all/{z}/{x}/{y}{r}.png';
        const rawCartoKey = import.meta.env.VITE_CARTO_BASEMAP_KEY;
        const cartoKey = typeof rawCartoKey === 'string' ? rawCartoKey.trim() : '';
        return {
            url: cartoKey ? `${cartoBasemapUrl}?key=${encodeURIComponent(cartoKey)}` : cartoBasemapUrl,
            attribution:
                '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
        };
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

            const basemap = basemapTilesForHost(window.location.hostname);

            L.tileLayer(basemap.url, {
                attribution: basemap.attribution,
                maxZoom: 20,
                noWrap: true
            }).addTo(map);

            const donutPane = map.createPane('attributeDonutPane');
            donutPane.style.zIndex = '350';
            donutPane.style.pointerEvents = 'auto';

            const layer = L.layerGroup().addTo(map);
            if (cancelled) {
                map.remove();
                return;
            }

            mountedMap = map;
            mapInstance = map;
            markersLayer = layer;
            leafletApi = L;

            const resyncMarkersNoFit = (): void => {
                if (cancelled || !mountedMap || !leafletApi || !markersLayer) return;
                mountedMap.invalidateSize({ animate: false });
                syncLeafletMarkers(leafletApi, mountedMap, markersLayer, markers);
                reflowPinnedLatLngLayers();
            };

            resizeObserver = new ResizeObserver(() => resyncMarkersNoFit());
            resizeObserver.observe(mapContainer);

            const syncDonutsAndMarkers = () => {
                if (!mountedMap || !leafletApi || !markersLayer) return;
                syncLeafletMarkers(leafletApi, mountedMap, markersLayer, markers);
                reflowPinnedLatLngLayers();
            };
            const markUserInteracted = () => {
                userInteractedWithMap = true;
            };
            map.on('zoomend moveend', syncDonutsAndMarkers);
            map.on('zoomstart movestart dragstart', markUserInteracted);

            /*
             Leaflet caches container pixel size when the div still has latent flex sizing (delay between mount and
             final min-h-0/flex-1 height). Labels + SVG/canvas layers then drift until zoom/move invalidates —
             recreate that fix by waiting for DOM layout before first fit/sync and re-sync after two animation frames.
            */
            map.whenReady(() => {
                if (cancelled) return;
                void tick().then(() => {
                    if (cancelled || !mountedMap || !leafletApi || !markersLayer) return;
                    let attempts = 0;
                    const startupSync = () => {
                        if (cancelled || !mountedMap || !leafletApi || !markersLayer) return;
                        mountedMap.invalidateSize({ animate: false });
                        syncLeafletMarkers(leafletApi, mountedMap, markersLayer, markers);
                        reflowPinnedLatLngLayers();
                        if (!hasUsableMapViewport(mountedMap) && attempts < 20) {
                            attempts += 1;
                            requestAnimationFrame(startupSync);
                        }
                    };
                    startupSync();
                });
            });
        })();

        return () => {
            cancelled = true;
            resizeObserver?.disconnect();
            resizeObserver = null;
            const lg = markersLayer;
            if (lg) clearAllCompanyMapLayers(lg);
            mountedMap?.off('zoomend moveend');
            mountedMap?.off('zoomstart movestart dragstart');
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
        [...selectedAttributes].sort((a, b) => a.localeCompare(b)).join(',');
        if (!L || !m || !lg) return;
        syncLeafletMarkers(L, m, lg, data);
        reflowPinnedLatLngLayers();
    });
</script>

<div class="map-page-root flex min-h-0 min-w-0 flex-1 flex-col gap-2">
    <h1 class="relative z-10 shrink-0 text-xl font-semibold text-slate-100">Map</h1>
    <p class="relative z-10 max-w-2xl shrink-0 text-sm text-slate-400">
        Companies are shown at their headquarters. Circle size reflects net worth (square-root scale). Your company uses
        the highlight color; acquired companies match their owner. Bankrupt companies use a dashed, muted style.
    </p>
    <div class="relative z-10 flex shrink-0 flex-wrap items-center gap-2 text-xs">
        <span class="rounded border border-emerald-500/40 bg-emerald-500/15 px-2 py-1 text-emerald-200">Active</span>
        <span class="rounded border border-sky-500/40 bg-sky-500/15 px-2 py-1 text-sky-200">Acquired</span>
        <span class="rounded border border-zinc-500/40 bg-zinc-500/15 px-2 py-1 text-zinc-200">Bankrupt</span>
        {#each industryPresence.slice(0, 5) as presence (presence.industry)}
            <span class="rounded border border-slate-600 bg-slate-800/70 px-2 py-1 text-slate-200">
                {presence.label}: {presence.count}
            </span>
        {/each}
    </div>
    <div class="relative z-10 shrink-0 rounded-md border border-zinc-700/80 bg-zinc-900/70 p-2">
        <p class="mb-2 text-xs font-semibold text-zinc-200">Location Attributes</p>
        <div
            class="grid max-h-[min(40vh,14rem)] min-h-0 grid-cols-1 gap-1 overflow-y-auto overscroll-y-contain text-xs text-zinc-200 md:grid-cols-2 xl:grid-cols-3"
        >
            {#each LOCATION_ATTRIBUTES as attr (attr.id)}
                <div class="map-attribute-row rounded px-1 py-0.5 hover:bg-zinc-800/70">
                    <label class="flex min-w-0 cursor-pointer items-center gap-2">
                        <input
                            type="checkbox"
                            class="h-3.5 w-3.5 accent-emerald-500"
                            checked={selectedAttributes.includes(attr.id)}
                            onchange={e =>
                                toggleAttributeSelection(attr.id, (e.currentTarget as HTMLInputElement).checked)}
                        />
                        <span class="truncate">{attr.label}</span>
                    </label>
                    <div class="map-attribute-gradient" aria-hidden="true">
                        <span class="map-attribute-gradient-label map-attribute-gradient-label--left">
                            {attr.badLabel}
                        </span>
                        <span class="map-attribute-gradient-label map-attribute-gradient-label--right">
                            {attr.goodLabel}
                        </span>
                    </div>
                </div>
            {/each}
        </div>
    </div>
    <div
        bind:this={mapContainer}
        class="map-leaflet-container relative z-0 min-h-[500px] w-full min-w-0 flex-1 overflow-hidden rounded-lg border border-zinc-800 bg-black"
        role="application"
        aria-label="World map of companies"
    ></div>
</div>

<style>
    /* Same element has both classes; descendant selector .map-leaflet-container .leaflet-container did not match */
    :global(.map-leaflet-container.leaflet-container) {
        font-family: inherit;
        height: 100%;
        min-height: 600px;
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

    :global(.map-attribute-donut-icon),
    :global(.map-attribute-donut-icon.leaflet-div-icon) {
        background: none !important;
        border: none !important;
        overflow: visible !important;
    }

    :global(.map-attribute-donut-svg) {
        display: block;
        overflow: visible;
        pointer-events: auto;
    }

    .map-attribute-row {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        min-width: 0;
    }

    .map-attribute-gradient {
        position: relative;
        flex: 0 0 132px;
        width: 132px;
        height: 1.05rem;
        border-radius: 0.3rem;
        border: 1px solid rgb(82 82 91 / 0.8);
        background: linear-gradient(90deg, #ef4444 0%, #0b0f17 50%, #22c55e 100%);
        overflow: hidden;
    }

    .map-attribute-gradient-label {
        position: absolute;
        top: 50%;
        transform: translateY(-50%);
        font-size: 0.58rem;
        font-weight: 600;
        line-height: 1;
        color: #f4f4f5;
        text-shadow:
            0 1px 1px rgb(0 0 0 / 0.75),
            0 0 2px rgb(0 0 0 / 0.75);
        pointer-events: none;
        white-space: nowrap;
    }

    .map-attribute-gradient-label--left {
        left: 0.25rem;
    }

    .map-attribute-gradient-label--right {
        right: 0.25rem;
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
