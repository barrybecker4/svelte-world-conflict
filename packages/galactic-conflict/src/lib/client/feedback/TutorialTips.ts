import type { GalacticGameStateData, Planet } from '$lib/game/entities/gameTypes';
import { hasInstructionBeenShown, markInstructionAsShown } from '$lib/client/stores/clientStorage';
import { GALACTIC_CONSTANTS, GAME_STATUS } from '$lib/game/constants/gameConstants';
import { getPlanetRadius } from '$lib/game/entities/Planet';

export interface TooltipData {
    id: string;
    x: number; // percentage (0-100)
    y: number; // percentage (0-100)
    text: string;
    width?: number;
}

const TIP_WIDTH = 14;

// Instruction keys for tracking (use simple keys, not the full text)
const INSTRUCTION_KEYS = {
    DRAG_TO_SEND_ARMADA: 'gc_tip_drag_armada',
    DOUBLE_CLICK_BUILD: 'gc_tip_double_click_build'
} as const;

// Instruction text to display
const INSTRUCTIONS = {
    DRAG_TO_SEND_ARMADA: 'Drag from your planet to another in order to send an armada',
    DOUBLE_CLICK_BUILD: 'Double click on a planet that you own in order to build spaceships using mined resources'
} as const;

/**
 * Manages contextual tutorial tooltips during gameplay
 */
export class TutorialTips {
    private dismissedTooltips: Set<string> = new Set();

    /**
     * Check if a tooltip should be shown (not already shown or dismissed)
     */
    private shouldShowTooltip(key: string): boolean {
        return !hasInstructionBeenShown(key) && !this.dismissedTooltips.has(key);
    }

    /**
     * Get tooltips to display based on current game state
     */
    getTooltips(
        gameState: GalacticGameStateData | null,
        currentPlayerId: number | null
    ): TooltipData[] {
        if (!gameState || currentPlayerId === null) {
            return [];
        }

        // Don't show tooltips if game is completed
        if (gameState.status === GAME_STATUS.COMPLETED) {
            return [];
        }

        // Only show tips for human players
        const currentPlayer = gameState.players?.find(p => p.slotIndex === currentPlayerId);
        if (!currentPlayer || currentPlayer.isAI) {
            return [];
        }

        const tooltips: TooltipData[] = [];

        // Get player's resources
        const playerResources = gameState.resourcesByPlayer?.[currentPlayerId] ?? 0;

        // First tooltip: Show at game start near player's homeworld
        // Show when resources are 0 or very small (< 1)
        const shouldShowFirstTooltip = playerResources < 1 && this.shouldShowTooltip(INSTRUCTION_KEYS.DRAG_TO_SEND_ARMADA);
        if (shouldShowFirstTooltip) {
            const homeworld = this.findPlayerHomeworld(gameState.planets, currentPlayerId);
            if (homeworld) {
                tooltips.push({
                    id: INSTRUCTION_KEYS.DRAG_TO_SEND_ARMADA,
                    x: this.galaxyToPercentX(homeworld.position.x),
                    y: this.getTooltipYAbovePlanet(homeworld),
                    text: INSTRUCTIONS.DRAG_TO_SEND_ARMADA,
                    width: TIP_WIDTH
                });
            }
        }

        // Second tooltip: Show once resources have been produced
        // Show when resources > 0 and first tooltip is not currently showing
        // The first tooltip is not showing if:
        //   1. It was dismissed/shown already, OR
        //   2. Resources >= 1 (so the condition playerResources < 1 is false)
        const firstTooltipWasDismissed = hasInstructionBeenShown(INSTRUCTION_KEYS.DRAG_TO_SEND_ARMADA) || 
                                         this.dismissedTooltips.has(INSTRUCTION_KEYS.DRAG_TO_SEND_ARMADA);
        const firstTooltipIsShowing = shouldShowFirstTooltip;
        // Show second tooltip if resources > 0 AND first tooltip is not showing
        if (
            playerResources > 0 &&
            !firstTooltipIsShowing &&
            this.shouldShowTooltip(INSTRUCTION_KEYS.DOUBLE_CLICK_BUILD)
        ) {
            const ownedPlanet = this.findOwnedPlanet(gameState.planets, currentPlayerId);
            if (ownedPlanet) {
                tooltips.push({
                    id: INSTRUCTION_KEYS.DOUBLE_CLICK_BUILD,
                    x: this.galaxyToPercentX(ownedPlanet.position.x),
                    y: this.getTooltipYAbovePlanet(ownedPlanet),
                    text: INSTRUCTIONS.DOUBLE_CLICK_BUILD,
                    width: TIP_WIDTH
                });
            }
        }

        return tooltips;
    }

    /**
     * Find the player's homeworld (first planet owned by the player)
     */
    private findPlayerHomeworld(planets: Planet[], playerId: number): Planet | null {
        // Find the first planet owned by this player (typically the homeworld)
        return planets.find(p => p.ownerId === playerId) || null;
    }

    /**
     * Find any planet owned by the player
     */
    private findOwnedPlanet(planets: Planet[], playerId: number): Planet | null {
        return planets.find(p => p.ownerId === playerId) || null;
    }

    /**
     * Dismiss a tooltip (prevents it from showing again this session and permanently)
     */
    dismissTooltip(tooltipId: string): void {
        this.markTooltipAsShown(tooltipId);
    }

    /**
     * Mark a tooltip as shown (saves to localStorage)
     */
    markTooltipAsShown(tooltipId: string): void {
        this.dismissedTooltips.add(tooltipId);
        markInstructionAsShown(tooltipId);
    }

    /**
     * Clear all tutorial progress (for testing)
     */
    static resetAllTutorials(): void {
        localStorage.removeItem('gc_first_time_instructions');
    }

    /**
     * Convert galaxy x coordinate (0-GALAXY_WIDTH) to percentage (0-100)
     */
    private galaxyToPercentX(x: number): number {
        return (x / GALACTIC_CONSTANTS.GALAXY_WIDTH) * 100;
    }

    /**
     * Convert galaxy y coordinate (0-GALAXY_HEIGHT) to percentage (0-100)
     */
    private galaxyToPercentY(y: number): number {
        return (y / GALACTIC_CONSTANTS.GALAXY_HEIGHT) * 100;
    }

    /**
     * Calculate tooltip Y position to appear just above the planet
     * The tooltip has an arrow pointing down, so we position it so the arrow points to the top of the planet
     * 
     * The Tooltip component uses: bottom = 100 - y, where y is percentage from top (0-100)
     * So we calculate where the arrow (bottom of tooltip) should be and convert to percentage from top
     */
    private getTooltipYAbovePlanet(planet: Planet): number {
        const planetY = planet.position.y;
        const planetRadius = getPlanetRadius(planet.volume);
        
        // Calculate the planet's top edge in galaxy coordinates
        const planetTopY = planetY - planetRadius;
        
        // Position tooltip arrow (bottom of tooltip) just above the planet's top
        // Add small offset to ensure tooltip doesn't overlap planet (about 10px for spacing)
        const offsetAbovePlanet = 10;
        const arrowY = planetTopY - offsetAbovePlanet;
        
        // Ensure arrow doesn't go above the map
        const clampedArrowY = Math.max(0, arrowY);
        
        // Convert to percentage from top (0-100)
        // This will be used by Tooltip component which sets bottom = 100 - y
        return this.galaxyToPercentY(clampedArrowY);
    }
}
