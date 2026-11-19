<script lang="ts">
    import { onDestroy } from 'svelte';
    import type { GalacticGameStateData, Planet } from '#lib/game/entities/gameTypes.js';
    import { FloatingTextMessage } from 'shared-ui';
    import type { BattleAnimationState } from '#lib/client/stores/battleAnimationStore.js';
    import {
        pendingPresentationUi,
        battleUnmaskEvents,
        drainReadyPresentationTexts,
        drainBattleUnmaskTexts,
        type FloatingTextItem
    } from '#lib/client/stores/presentationUiStore.js';

    export let gameState: GalacticGameStateData;
    export let svgElement: SVGSVGElement | null;
    export let battleAnimations: Map<string, BattleAnimationState>;

    interface DisplayFloatingText {
        id: string;
        x: number;
        y: number;
        text: string;
        color: string;
    }

    let floatingTexts: DisplayFloatingText[] = [];
    const shownIds = new Set<string>();
    const pendingTimeouts: ReturnType<typeof setTimeout>[] = [];

    function getScreenCoords(planet: Planet): { x: number; y: number } {
        if (!svgElement) return { x: 0, y: 0 };

        const svgRect = svgElement.getBoundingClientRect();
        const viewBox = svgElement.viewBox.baseVal;
        const scaleX = svgRect.width / viewBox.width;
        const scaleY = svgRect.height / viewBox.height;

        return {
            x: svgRect.left + planet.position.x * scaleX,
            y: svgRect.top + planet.position.y * scaleY
        };
    }

    function showItem(item: FloatingTextItem): void {
        if (shownIds.has(item.id)) return;
        shownIds.add(item.id);

        const planet = gameState.planets.find(p => p.id === item.planetId);
        if (!planet) return;

        const coords = getScreenCoords(planet);
        const display: DisplayFloatingText = {
            id: item.id,
            x: coords.x,
            y: coords.y + (item.offsetY ?? 0),
            text: item.text,
            color: item.color
        };

        const reveal = () => {
            floatingTexts = [...floatingTexts, display];
            const hideTimeout = setTimeout(() => {
                floatingTexts = floatingTexts.filter(ft => ft.id !== item.id);
            }, 3000);
            pendingTimeouts.push(hideTimeout);
        };

        if (item.delayMs && item.delayMs > 0) {
            pendingTimeouts.push(setTimeout(reveal, item.delayMs));
        } else {
            reveal();
        }
    }

    function activeBattlePlanetIds(): Set<number> {
        return new Set([...battleAnimations.values()].map(a => a.replay.planetId));
    }

    function processPendingReady(): void {
        const current = $pendingPresentationUi;
        if (
            current.reinforcements.length === 0 &&
            current.conquests.length === 0 &&
            current.eliminations.length === 0
        ) {
            return;
        }

        const { texts, pending } = drainReadyPresentationTexts(current, activeBattlePlanetIds());
        if (texts.length === 0) {
            return;
        }

        pendingPresentationUi.set(pending);
        for (const item of texts) {
            showItem(item);
        }
    }

    function processUnmasks(): void {
        const unmasks = $battleUnmaskEvents;
        if (unmasks.length === 0) return;

        battleUnmaskEvents.set([]);
        let pending = $pendingPresentationUi;

        for (const unmask of unmasks) {
            const planet = gameState.planets.find(p => p.id === unmask.planetId);
            const liveShips = planet?.ships ?? unmask.winnerShipsRemaining;
            const result = drainBattleUnmaskTexts(pending, unmask, liveShips);
            pending = result.pending;
            for (const item of result.texts) {
                showItem(item);
            }
        }

        pendingPresentationUi.set(pending);
    }

    // Unmasks first (flush deferred + AI delta), then ready texts for idle planets
    $: {
        $pendingPresentationUi;
        $battleUnmaskEvents;
        battleAnimations;
        gameState;
        processUnmasks();
        processPendingReady();
    }

    onDestroy(() => {
        for (const t of pendingTimeouts) {
            clearTimeout(t);
        }
    });
</script>

{#each floatingTexts as floatingText (floatingText.id)}
    <FloatingTextMessage
        x={floatingText.x}
        y={floatingText.y}
        text={floatingText.text}
        color={floatingText.color}
    />
{/each}
