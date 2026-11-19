import type { GameEvent } from '#lib/game/types.js';

export interface SystemVisualTheme {
    label: string;
    badgeClass: string;
    accentClass: string;
}

export function getSystemThemeForEvent(event: GameEvent): SystemVisualTheme {
    switch (event.type) {
        case 'tech_unlock':
        case 'patent_discovered':
            return {
                label: 'Research',
                badgeClass: 'bg-indigo-500/20 text-indigo-200 border-indigo-400/40',
                accentClass: 'border-l-indigo-400'
            };
        case 'policy_resolved':
            return {
                label: 'Policy',
                badgeClass: 'bg-cyan-500/20 text-cyan-200 border-cyan-400/40',
                accentClass: 'border-l-cyan-400'
            };
        case 'player_deal':
            return {
                label: 'Markets',
                badgeClass: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40',
                accentClass: 'border-l-emerald-400'
            };
        case 'black_swan':
        case 'world_event':
            return {
                label: 'World Risk',
                badgeClass: 'bg-rose-500/20 text-rose-200 border-rose-400/40',
                accentClass: 'border-l-rose-400'
            };
        default:
            return {
                label: 'Company Health',
                badgeClass: 'bg-slate-500/20 text-slate-200 border-slate-400/40',
                accentClass: 'border-l-slate-400'
            };
    }
}
