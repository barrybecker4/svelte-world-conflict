import type { Planet } from '#lib/game/entities/gameTypes.js';
import { getPlanetRadius } from '#lib/game/entities/Planet.js';
import { GALACTIC_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { TOOLTIP_WIDTH, TOOLTIP_HEIGHT, TOOLTIP_OFFSET } from '#lib/components/galaxy/tooltipConstants.js';

/**
 * Convert screen coordinates to SVG coordinates
 * Uses SVG's built-in coordinate transformation to handle viewBox and preserveAspectRatio correctly
 * Works with any pointer event (mouse, touch, stylus, etc.)
 */
export function screenToSVGCoordinates(
    event: PointerEvent,
    svgElement: SVGSVGElement
): { x: number; y: number } | null {
    // Use SVG's built-in coordinate transformation
    const point = svgElement.createSVGPoint();
    point.x = event.clientX;
    point.y = event.clientY;

    // Transform from screen coordinates to SVG coordinates
    const screenCTM = svgElement.getScreenCTM();
    if (!screenCTM) return null;

    const svgPoint = point.matrixTransform(screenCTM.inverse());

    return {
        x: svgPoint.x,
        y: svgPoint.y
    };
}

/**
 * Find the nearest planet at the given SVG coordinates.
 * Uses the larger of `clickRadius` and the planet's visual hit area so large
 * planets remain easy to target, and nearest-wins so overlapping radii are stable.
 */
export function findPlanetAtPosition(
    planets: Planet[],
    x: number,
    y: number,
    clickRadius: number = 30
): Planet | undefined {
    let nearest: Planet | undefined;
    let nearestDistance = Infinity;

    for (const planet of planets) {
        const dx = planet.position.x - x;
        const dy = planet.position.y - y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        const hitRadius = Math.max(clickRadius, getPlanetRadius(planet.volume) + 8);

        if (distance < hitRadius && distance < nearestDistance) {
            nearest = planet;
            nearestDistance = distance;
        }
    }

    return nearest;
}

/**
 * Adjust tooltip position to account for SVG viewBox scaling within container
 * The SVG uses preserveAspectRatio="xMidYMid meet", so it may not fill the container
 * This converts SVG-relative percentages to container-relative percentages
 */
export function getAdjustedTooltipPosition(
    svgElement: SVGSVGElement | null,
    tooltipX: number,
    tooltipY: number
): { x: number; y: number } {
    if (!svgElement) {
        return { x: tooltipX, y: tooltipY };
    }

    const container = svgElement.parentElement;
    if (!container) {
        return { x: tooltipX, y: tooltipY };
    }

    const svgRect = svgElement.getBoundingClientRect();
    const containerRect = container.getBoundingClientRect();
    const viewBox = svgElement.viewBox.baseVal;

    // Calculate how the SVG is scaled and positioned within the container
    const scaleX = svgRect.width / viewBox.width;
    const scaleY = svgRect.height / viewBox.height;
    const scale = Math.min(scaleX, scaleY); // preserveAspectRatio uses the smaller scale

    // Calculate actual SVG dimensions within container (accounting for aspect ratio)
    const actualSvgWidth = viewBox.width * scale;
    const actualSvgHeight = viewBox.height * scale;

    // Calculate offset from container edges (centered)
    const offsetX = (containerRect.width - actualSvgWidth) / 2;
    const offsetY = (containerRect.height - actualSvgHeight) / 2;

    // Convert SVG percentage to container percentage
    // tooltipX and tooltipY are percentages (0-100) of the SVG viewBox
    const svgXPercent = tooltipX / 100;
    const svgYPercent = tooltipY / 100;

    // Calculate position in container pixels
    const containerX = offsetX + svgXPercent * actualSvgWidth;
    const containerY = offsetY + svgYPercent * actualSvgHeight;

    // Convert back to container percentages
    const containerXPercent = (containerX / containerRect.width) * 100;
    const containerYPercent = (containerY / containerRect.height) * 100;

    return {
        x: containerXPercent,
        y: containerYPercent
    };
}

/**
 * Calculate the position for a planet tooltip, accounting for available space
 * and ensuring the tooltip stays within the galaxy bounds
 */
export function calculatePlanetTooltipPosition(planet: Planet): { x: number; y: number } {
    const radius = getPlanetRadius(planet.volume);
    const spaceOnRight = GALACTIC_CONSTANTS.GALAXY_WIDTH - (planet.position.x + radius);
    const spaceOnLeft = planet.position.x - radius;
    const showTooltipOnLeft =
        spaceOnRight < TOOLTIP_WIDTH + TOOLTIP_OFFSET && spaceOnLeft > TOOLTIP_WIDTH + TOOLTIP_OFFSET;

    const tooltipX = showTooltipOnLeft
        ? planet.position.x - radius - TOOLTIP_WIDTH - TOOLTIP_OFFSET
        : planet.position.x + radius + TOOLTIP_OFFSET;

    const tooltipY = Math.max(
        5,
        Math.min(planet.position.y - TOOLTIP_HEIGHT / 2, GALACTIC_CONSTANTS.GALAXY_HEIGHT - TOOLTIP_HEIGHT - 5)
    );

    return { x: tooltipX, y: tooltipY };
}
