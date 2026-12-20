export const LOBBY_HOME_PATH = '/?view=lobby';

export function shouldOpenLobbyView(search = typeof window !== 'undefined' ? window.location.search : ''): boolean {
    return new URLSearchParams(search).get('view') === 'lobby';
}
