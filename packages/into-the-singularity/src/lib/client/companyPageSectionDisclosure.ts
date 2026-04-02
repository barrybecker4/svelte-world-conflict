const STORAGE_KEY = 'its_company_page_sections';

export interface CompanyPageSectionDisclosure {
    financialMetricsOpen: boolean;
}

const DEFAULT: CompanyPageSectionDisclosure = {
    financialMetricsOpen: false
};

export function loadCompanyPageSectionDisclosure(): CompanyPageSectionDisclosure {
    if (typeof localStorage === 'undefined') {
        return { ...DEFAULT };
    }
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return { ...DEFAULT };
        const p = JSON.parse(raw) as Partial<CompanyPageSectionDisclosure>;
        return {
            financialMetricsOpen:
                typeof p.financialMetricsOpen === 'boolean' ? p.financialMetricsOpen : DEFAULT.financialMetricsOpen
        };
    } catch {
        return { ...DEFAULT };
    }
}

export function saveCompanyPageSectionDisclosure(state: CompanyPageSectionDisclosure): void {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
        // ignore quota / private mode
    }
}
