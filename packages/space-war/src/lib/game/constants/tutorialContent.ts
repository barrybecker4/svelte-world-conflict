export const TUTORIAL_CARDS = [
    {
        title: 'Controls',
        content: [
            'Arrow keys and Space are alternatives.',
            'Use < and > or , and . (or +/− on mobile) to zoom the viewport.',
            'On mobile, use on-screen buttons.'
        ],
        image: '/tutorial/keyboard-controls.svg',
        imageAlt:
            'QWE ASD ZXC keyboard: Q fire phasers, W cloak, E fire photons; A rotate CCW, S thrust, D rotate CW; Z energy, X hyperspace, C shield energy.'
    },
    {
        title: 'Weapons',
        content: ['Phasers are short-range hitscan beams.', 'Photons are slow projectiles affected by gravity.']
    },
    {
        title: 'Energy',
        content: [
            'Energy and shield pools recharge over time.',
            'Thrust, phasers, photons, and hyperspace consume energy. Z/C shift max capacity between pools. W cloaks. X hyperspace jumps.'
        ]
    },
    {
        title: 'Planets & Scoring',
        content: [
            'Planets pull ships and photons. They are solid — slow contact drains shields; a fast hit destroys your ship.',
            'Most kills when time expires wins; ties go to fewer deaths, and a full tie is a draw. You respawn after a short delay.'
        ]
    }
];
