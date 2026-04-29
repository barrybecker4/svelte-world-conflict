const STORAGE_KEY = 'its_engagement_metrics_v1';

type MetricCounters = Record<string, number>;

function readCounters(): MetricCounters {
    if (typeof window === 'undefined' || typeof localStorage === 'undefined') return {};
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return {};
        const parsed = JSON.parse(raw) as MetricCounters;
        return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
        return {};
    }
}

function writeCounters(counters: MetricCounters): void {
    if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(counters));
    } catch {
        // ignore quota / private mode failures
    }
}

export function bumpEngagementMetric(metricName: string): void {
    if (!metricName) return;
    const counters = readCounters();
    counters[metricName] = (counters[metricName] ?? 0) + 1;
    writeCounters(counters);
}
