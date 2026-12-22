export type GameKvBinding =
    | 'WORLD_CONFLICT_KV'
    | 'GALACTIC_CONFLICT_KV'
    | 'GALACTOPOLY_KV'
    | 'INTO_THE_SINGULARITY_KV'
    | 'FERMI_SHOWDOWN_KV'
    | 'QUANTUM_TTT_KV'
    | 'DND_KV'
    | 'TANK_BATTLE_KV'
    | 'SPACE_WAR_KV'
    | 'BOGGLE_KV'
    | 'BABBLE_KV'
    | 'MATCHWISE_KV'
    | 'CAPABLANCA_SHOGI_KV'
    | 'SUDOKU_RACE_KV'
    | 'WARFRONT_KV'
    | 'SNAKE_KV'
    | 'WEB_HOCKEY_KV'
    | 'SPLASH_KV'
    | 'MQ_KV'
    | 'Q_DAY_KV'
    | 'BARRICADE_KV'
    | 'CODE_CRACKER_KV'
    | 'TIC_TAC_TOE_KV';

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
    },
    {
        id: 'tank-battle',
        label: 'Tank Battle',
        kvBinding: 'TANK_BATTLE_KV',
        statsPrefix: 'tb_stats:',
        color: '#22d3ee',
        mergeStartedNames: false
    },
    {
        id: 'space-war',
        label: 'Space War',
        kvBinding: 'SPACE_WAR_KV',
        statsPrefix: 'sw_stats:',
        color: '#6366f1',
        mergeStartedNames: false
    },
    {
        id: 'word-shake',
        label: 'Word Shake',
        kvBinding: 'BOGGLE_KV',
        statsPrefix: 'boggle_stats:',
        color: '#34d399',
        mergeStartedNames: true
    },
    {
        id: 'babble',
        label: 'Babble',
        kvBinding: 'BABBLE_KV',
        statsPrefix: 'babble_stats:',
        color: '#f59e0b',
        mergeStartedNames: true
    },
    {
        id: 'matchwise',
        label: 'Matchwise',
        kvBinding: 'MATCHWISE_KV',
        statsPrefix: 'matchwise_stats:',
        color: '#ec4899',
        mergeStartedNames: true
    },
    {
        id: 'capablanca-shogi',
        label: 'Capablanca Shogi Chess',
        kvBinding: 'CAPABLANCA_SHOGI_KV',
        statsPrefix: 'csc_stats:',
        color: '#a78bfa',
        mergeStartedNames: false
    },
    {
        id: 'sudoku-race',
        label: 'Sudoku Race',
        kvBinding: 'SUDOKU_RACE_KV',
        statsPrefix: 'sudoku_race_stats:',
        color: '#14b8a6',
        mergeStartedNames: true
    },
    {
        id: 'warfront',
        label: 'Warfront',
        kvBinding: 'WARFRONT_KV',
        statsPrefix: 'wf_stats:',
        color: '#84cc16',
        mergeStartedNames: false
    },
    {
        id: 'snake',
        label: 'Snake',
        kvBinding: 'SNAKE_KV',
        statsPrefix: 'sn_stats:',
        color: '#10b981',
        mergeStartedNames: false
    },
    {
        id: 'web-hockey',
        label: 'Web Hockey',
        kvBinding: 'WEB_HOCKEY_KV',
        statsPrefix: 'wh_stats:',
        color: '#0ea5e9',
        mergeStartedNames: false
    },
    {
        id: 'splash',
        label: 'Splash',
        kvBinding: 'SPLASH_KV',
        statsPrefix: 'splash_stats:',
        color: '#0891b2',
        mergeStartedNames: false
    },
    {
        id: 'mastery-quest',
        label: 'Mastery Quest',
        kvBinding: 'MQ_KV',
        statsPrefix: 'mq_stats:',
        color: '#f43f5e',
        mergeStartedNames: true
    },
    {
        id: 'q-day',
        label: 'Q-Day',
        kvBinding: 'Q_DAY_KV',
        statsPrefix: 'qd_stats:',
        color: '#14b8a6',
        mergeStartedNames: true
    },
    {
        id: 'barricade',
        label: 'Barricade',
        kvBinding: 'BARRICADE_KV',
        statsPrefix: 'bar_stats:',
        color: '#fb7185',
        mergeStartedNames: false
    },
    {
        id: 'code-cracker',
        label: 'Code Cracker',
        kvBinding: 'CODE_CRACKER_KV',
        statsPrefix: 'cc_stats:',
        color: '#38bdf8',
        mergeStartedNames: true
    },
    {
        id: 'conscious-call',
        label: 'Conscious Call',
        kvBinding: 'CONSCIOUS_CALL_KV',
        statsPrefix: 'ccall_stats:',
        color: '#f59e0b',
        mergeStartedNames: true
    },
    {
        id: 'tic-tac-toe',
        label: 'Tic-Tac-Toe',
        kvBinding: 'TIC_TAC_TOE_KV',
        statsPrefix: 'ttt_stats:',
        color: '#94a3b8',
        mergeStartedNames: true
    }
];
