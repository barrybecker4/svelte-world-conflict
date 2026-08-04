import type { HomeView } from '$lib/routes/home/homeView';

export function shouldEnableLobbyWs(
    currentView: HomeView,
    showNameInput: boolean,
    hasManager: boolean
): boolean {
    return (currentView === 'home' || currentView === 'lobby') && !showNameInput && hasManager;
}
