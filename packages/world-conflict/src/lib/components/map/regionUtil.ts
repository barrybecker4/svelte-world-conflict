import type { Region } from '#lib/game/entities/gameTypes.js';

/**
 * utility functions for GameMap component grouped into a single object
 */
const regionUtil = {
    /**
     * Convert border points to SVG path
     */
    pointsToPath(points: Array<{ x: number; y: number }>): string {
        if (!points || points.length < 3) return '';

        let path = `M ${points[0].x},${points[0].y}`;
        for (let i = 1; i < points.length; i++) {
            path += ` L ${points[i].x},${points[i].y}`;
        }
        path += ' Z';

        return path;
    },

    createFallbackCircle(region: Region): string {
        const radius = 35;
        return `M ${region.x + radius},${region.y} A ${radius},${radius} 0 1,1 ${region.x + radius - 0.1},${region.y} Z`;
    }
};

export default regionUtil;
