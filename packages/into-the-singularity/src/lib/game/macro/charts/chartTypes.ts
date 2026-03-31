export interface ChartDataset {
    label: string;
    data: (number | null)[];
    color: string;
    yAxisID?: 'y' | 'y1';
}

export interface ChartData {
    labels: string[];
    datasets: ChartDataset[];
}
