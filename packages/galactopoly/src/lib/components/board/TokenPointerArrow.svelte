<script lang="ts">
    const ARROW_LENGTH = 60;

    interface Props {
        boardWrapperRef: HTMLDivElement | null;
        currentPlayerPosition: number;
        visible: boolean;
    }

    let { boardWrapperRef, currentPlayerPosition, visible }: Props = $props();

    interface ArrowGeometry {
        startX: number;
        startY: number;
        endX: number;
        endY: number;
        width: number;
        height: number;
    }

    let geometry = $state<ArrowGeometry | null>(null);

    /**
     * Find where the line from (ax,ay) to (bx,by) first hits the rect [left, right, top, bottom].
     * Returns t in (0, 1] for point P(t) = (ax + t*(bx-ax), ay + t*(by-ay)), or null if no hit.
     */
    function lineRectIntersection(
        ax: number,
        ay: number,
        bx: number,
        by: number,
        left: number,
        right: number,
        top: number,
        bottom: number
    ): number | null {
        const dx = bx - ax;
        const dy = by - ay;
        let bestT: number | null = null;
        if (Math.abs(dx) > 1e-9) {
            let t = (left - ax) / dx;
            if (t > 0 && t <= 1) {
                const y = ay + t * dy;
                if (y >= top && y <= bottom && (bestT === null || t < bestT))
                    bestT = t;
            }
            t = (right - ax) / dx;
            if (t > 0 && t <= 1) {
                const y = ay + t * dy;
                if (y >= top && y <= bottom && (bestT === null || t < bestT))
                    bestT = t;
            }
        }
        if (Math.abs(dy) > 1e-9) {
            let t = (top - ay) / dy;
            if (t > 0 && t <= 1) {
                const x = ax + t * dx;
                if (x >= left && x <= right && (bestT === null || t < bestT))
                    bestT = t;
            }
            t = (bottom - ay) / dy;
            if (t > 0 && t <= 1) {
                const x = ax + t * dx;
                if (x >= left && x <= right && (bestT === null || t < bestT))
                    bestT = t;
            }
        }
        return bestT;
    }

    function computeGeometry(): void {
        if (!boardWrapperRef || !visible) {
            geometry = null;
            return;
        }
        const spaceEl = boardWrapperRef.querySelector(
            `[data-space-position="${currentPlayerPosition}"]`
        ) as HTMLElement | null;
        if (!spaceEl) {
            geometry = null;
            return;
        }
        const wrapperRect = boardWrapperRef.getBoundingClientRect();
        const spaceRect = spaceEl.getBoundingClientRect();
        const boardCenterX = wrapperRect.width / 2;
        const boardCenterY = wrapperRect.height / 2;
        const spaceCenterX =
            spaceRect.left - wrapperRect.left + spaceRect.width / 2;
        const spaceCenterY =
            spaceRect.top - wrapperRect.top + spaceRect.height / 2;
        const left = spaceRect.left - wrapperRect.left;
        const right = left + spaceRect.width;
        const top = spaceRect.top - wrapperRect.top;
        const bottom = top + spaceRect.height;

        const t = lineRectIntersection(
            boardCenterX,
            boardCenterY,
            spaceCenterX,
            spaceCenterY,
            left,
            right,
            top,
            bottom
        );
        const endX = t != null ? boardCenterX + t * (spaceCenterX - boardCenterX) : spaceCenterX;
        const endY = t != null ? boardCenterY + t * (spaceCenterY - boardCenterY) : spaceCenterY;

        const dx = endX - boardCenterX;
        const dy = endY - boardCenterY;
        const len = Math.sqrt(dx * dx + dy * dy);
        if (len < 1) {
            geometry = null;
            return;
        }
        const unitX = dx / len;
        const unitY = dy / len;
        const arrowLength = Math.min(ARROW_LENGTH, len);
        const startX = endX - arrowLength * unitX;
        const startY = endY - arrowLength * unitY;
        geometry = {
            startX,
            startY,
            endX,
            endY,
            width: wrapperRect.width,
            height: wrapperRect.height
        };
    }

    $effect(() => {
        if (!boardWrapperRef || !visible) {
            geometry = null;
            return;
        }
        currentPlayerPosition;
        computeGeometry();
        const wrapper = boardWrapperRef;
        const ro = new ResizeObserver(() => {
            computeGeometry();
        });
        ro.observe(wrapper);
        return () => ro.disconnect();
    });
</script>

{#if visible && geometry}
    <div class="arrow-overlay" aria-hidden="true">
        <svg
            class="arrow-svg"
            viewBox="0 0 {geometry.width} {geometry.height}"
            preserveAspectRatio="none"
        >
            <defs>
                <marker
                    id="arrowhead"
                    markerWidth="10"
                    markerHeight="7"
                    refX="9"
                    refY="3.5"
                    orient="auto"
                >
                    <polygon
                        points="0 0, 10 3.5, 0 7"
                        fill="white"
                        stroke="white"
                        stroke-width="0.5"
                    />
                </marker>
            </defs>
            <line
                x1={geometry.startX}
                y1={geometry.startY}
                x2={geometry.endX}
                y2={geometry.endY}
                stroke="white"
                stroke-width="3"
                stroke-linecap="round"
                marker-end="url(#arrowhead)"
            />
        </svg>
    </div>
{/if}

<style>
    .arrow-overlay {
        position: absolute;
        inset: 0;
        pointer-events: none;
        z-index: 30;
    }

    .arrow-svg {
        position: absolute;
        left: 0;
        top: 0;
        width: 100%;
        height: 100%;
        overflow: visible;
    }

    .arrow-svg line {
        filter: drop-shadow(0 0 2px rgba(0, 0, 0, 0.5));
    }
</style>
