export type GameKvBinding =
    | 'WORLD_CONFLICT_KV'
    | 'GALACTIC_CONFLICT_KV'
    | 'GALACTOPOLY_KV'
    | 'INTO_THE_SINGULARITY_KV'
    | 'FERMI_SHOWDOWN_KV'
    | 'QUANTUM_TTT_KV'
    | 'DND_KV';

export interface GameStatsConfigEntry {
    id: string;
    label: string;
    kvBinding: GameKvBinding;
    statsPrefix: string;
    color: string;
    mergeStartedNames: boolean;
}

export const GAME_STATS_CONFIG: GameStatsConfigEntry[] = [
    {
        id: 'world-conflict',
        label: 'World Conflict',
        kvBinding: 'WORLD_CONFLICT_KV',
        statsPrefix: 'wc_stats:',
        color: '#3b82f6',
        mergeStartedNames: false
    },
    {
        id: 'galactic-conflict',
        label: 'Galactic Conflict',
        kvBinding: 'GALACTIC_CONFLICT_KV',
        statsPrefix: 'gc_stats:',
        color: '#22c55e',
        mergeStartedNames: false
    },
    {
        id: 'galactopoly',
        label: 'Galactopoly',
        kvBinding: 'GALACTOPOLY_KV',
        statsPrefix: 'gp_stats:',
        color: '#eab308',
        mergeStartedNames: false
    },
    {
        id: 'into-the-singularity',
        label: 'Into the Singularity',
        kvBinding: 'INTO_THE_SINGULARITY_KV',
        statsPrefix: 'its_stats:',
        color: '#a855f7',
        mergeStartedNames: true
    },
    {
        id: 'fermi-showdown',
        label: 'Fermi Showdown',
        kvBinding: 'FERMI_SHOWDOWN_KV',
        statsPrefix: 'fermi_stats:',
        color: '#ef4444',
        mergeStartedNames: false
    },
    {
        id: 'quantum-tic-tac-toe',
        label: 'Quantum Tic-Tac-Toe',
        kvBinding: 'QUANTUM_TTT_KV',
        statsPrefix: 'qttt_stats:',
        color: '#f97316',
        mergeStartedNames: false
    },
    {
        id: 'depths-and-dragons',
        label: 'Depths & Dragons',
        kvBinding: 'DND_KV',
        statsPrefix: 'dnd_stats:',
        color: '#06b6d4',
        mergeStartedNames: true
    }
];
