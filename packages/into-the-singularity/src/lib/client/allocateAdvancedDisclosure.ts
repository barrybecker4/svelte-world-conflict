const STORAGE_KEY = 'its_allocate_advanced';

export interface AllocateAdvancedDisclosure {
    open: boolean;
}

const DEFAULT: AllocateAdvancedDisclosure = {
    open: false
};

export function loadAllocateAdvancedDisclosure(): AllocateAdvancedDisclosure {
    if (typeof localStorage === 'undefined') {
        return { ...DEFAULT };
    }
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return { ...DEFAULT };
        const p = JSON.parse(raw) as Partial<AllocateAdvancedDisclosure>;
        return {
            open: typeof p.open === 'boolean' ? p.open : DEFAULT.open
        };
    } catch {
        return { ...DEFAULT };
    }
}

export function saveAllocateAdvancedDisclosure(state: AllocateAdvancedDisclosure): void {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
        // ignore quota / private mode
    }
}
