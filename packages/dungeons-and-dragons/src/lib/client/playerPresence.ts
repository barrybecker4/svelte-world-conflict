const TAB_ID =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `tab-${Date.now()}-${Math.random()}`;

function tabKey(gameId: string, playerSlot: number): string {
    return `dnd_tabs_${gameId}_${playerSlot}`;
}

function loadTabs(key: string): Record<string, true> {
    if (typeof localStorage === 'undefined') return {};
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return {};
        const parsed = JSON.parse(raw) as Record<string, unknown>;
        const tabs: Record<string, true> = {};
        for (const id of Object.keys(parsed)) tabs[id] = true;
        return tabs;
    } catch {
        return {};
    }
}

function saveTabs(key: string, tabs: Record<string, true>): void {
    if (typeof localStorage === 'undefined') return;
    if (Object.keys(tabs).length === 0) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(tabs));
}

export function registerPlayerTab(gameId: string, playerSlot: number): void {
    const key = tabKey(gameId, playerSlot);
    const tabs = loadTabs(key);
    tabs[TAB_ID] = true;
    saveTabs(key, tabs);
}

export function unregisterPlayerTab(gameId: string, playerSlot: number): boolean {
    const key = tabKey(gameId, playerSlot);
    const tabs = loadTabs(key);
    delete tabs[TAB_ID];
    saveTabs(key, tabs);
    return Object.keys(tabs).length === 0;
}

function postPlayerEvent(gameId: string, playerSlot: number, type: 'disconnect' | 'presence'): void {
    if (typeof window === 'undefined') return;
    const payload = JSON.stringify({
        type,
        playerId: String(playerSlot),
        timestamp: Date.now()
    });
    const url = `/api/game/${gameId}/player-event`;
    if (type === 'disconnect' && navigator.sendBeacon) {
        navigator.sendBeacon(url, new Blob([payload], { type: 'application/json' }));
        return;
    }
    void fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
        keepalive: type === 'disconnect'
    });
}

export function notifyPlayerDisconnect(gameId: string, playerSlot: number): void {
    postPlayerEvent(gameId, playerSlot, 'disconnect');
}

export function notifyPlayerPresence(gameId: string, playerSlot: number): void {
    postPlayerEvent(gameId, playerSlot, 'presence');
}

export function releasePlayerPresenceIfAlone(gameId: string, playerSlot: number): void {
    if (!unregisterPlayerTab(gameId, playerSlot)) return;
    notifyPlayerDisconnect(gameId, playerSlot);
}
