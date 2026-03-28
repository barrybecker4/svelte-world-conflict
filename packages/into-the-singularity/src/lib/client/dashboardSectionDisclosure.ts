const STORAGE_KEY = 'its_dashboard_sections';

export interface DashboardSectionDisclosure {
    financials: boolean;
    credit: boolean;
    world: boolean;
}

const DEFAULT: DashboardSectionDisclosure = {
    financials: true,
    credit: true,
    world: true
};

export function loadDashboardSectionDisclosure(): DashboardSectionDisclosure {
    if (typeof localStorage === 'undefined') {
        return { ...DEFAULT };
    }
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return { ...DEFAULT };
        const p = JSON.parse(raw) as Partial<DashboardSectionDisclosure>;
        return {
            financials: typeof p.financials === 'boolean' ? p.financials : DEFAULT.financials,
            credit: typeof p.credit === 'boolean' ? p.credit : DEFAULT.credit,
            world: typeof p.world === 'boolean' ? p.world : DEFAULT.world
        };
    } catch {
        return { ...DEFAULT };
    }
}

export function saveDashboardSectionDisclosure(state: DashboardSectionDisclosure): void {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
        // ignore quota / private mode
    }
}
