export interface ChartThresholds {
    goodAbove?: number;
    goodBelow?: number;
    badAbove?: number;
    badBelow?: number;
}

export interface ChartDataset {
    label: string;
    data: (number | null)[];
    color: string;
    yAxisID?: 'y' | 'y1';
    thresholds?: ChartThresholds;
}

export interface ChartData {
    labels: string[];
    datasets: ChartDataset[];
}
