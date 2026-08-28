// Shared types for UI components

export interface AudioSystem {
    isAudioEnabled: () => boolean;
    getIsEnabled: () => boolean;
    toggle: () => Promise<boolean>;
    playSound: (sound: string) => Promise<void>;
    /** Unlock audio on iOS/iPad; call synchronously in an activating gesture handler */
    unlockFromUserGesture?: () => void;
    /** Unlock from pointerdown/up using mouse-vs-touch activation rules */
    unlockFromPointerEvent?: (e: Pick<PointerEvent, 'type' | 'pointerType'>) => void;
}

// Type guard to check if an object implements AudioSystem interface
export function implementsAudioSystem(obj: any): obj is AudioSystem {
    return (
        typeof obj === 'object' &&
        obj !== null &&
        typeof obj.isAudioEnabled === 'function' &&
        typeof obj.getIsEnabled === 'function' &&
        typeof obj.toggle === 'function' &&
        typeof obj.playSound === 'function'
    );
}

export interface SoundItem {
    key: string;
    name: string;
    icon: string;
}

// Chart types (LineChart: null in data = gap; yAxisID for dual axis)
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
    /** When LineChart has rightAxisFormat, use 'y1' for right axis. Default 'y'. */
    yAxisID?: 'y' | 'y1';
    /** Optional threshold rules for point/segment coloring in LineChart. */
    thresholds?: ChartThresholds;
}

export interface StackedBarDataset {
    label: string;
    data: number[];
    color: string;
}

export interface PlayerHistoryRow {
    date: string;
    names: string[];
}

/** Optional vertical markers for LineChart (category x-axis by data index). */
export interface VerticalChartMarker {
    xIndex: number;
    label: string;
    color: string;
    borderWidth?: number;
}

export interface TurnBannerPlayer {
    name: string;
    slotIndex: number;
    color?: string;
}

export type ComparisonTooltipRow = {
    companyName: string;
    /** Single-line metric text (right-aligned in the tooltip). */
    value: string;
    isViewer?: boolean;
};

export interface AccountUser {
    id: string;
    email: string;
    emailVerified: boolean;
    displayName?: string | null;
    newsletterOptIn?: boolean;
}

export interface AccountEntitlement {
    status: string;
    plan?: string;
}

// Tutorial types
export interface TutorialCard {
    title: string;
    icon?: string;
    content: string[];
    image?: string;
    /** Shown when `image` is present (accessibility). */
    imageAlt?: string;
}
