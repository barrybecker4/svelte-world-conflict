/**
 * Chart/presentation view types used by pure game chart builders.
 * Kept local so `src/lib/game` does not depend on shared-ui.
 * Shapes align with shared-ui LineChart / marker props for the UI Adapter seam.
 */

export interface ChartThresholds {
    goodAbove?: number;
    goodBelow?: number;
    badAbove?: number;
    badBelow?: number;
}

export interface Dataset {
    label: string;
    data: (number | null)[];
    color: string;
    yAxisID?: 'y' | 'y1';
    thresholds?: ChartThresholds;
}

export interface VerticalChartMarker {
    xIndex: number;
    label: string;
    color: string;
    borderWidth?: number;
}
