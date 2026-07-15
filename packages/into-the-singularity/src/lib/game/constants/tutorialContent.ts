export interface TutorialCard {
    title: string;
    icon?: string;
    content: string[];
    image?: string;
    imageAlt?: string;
}

export const TUTORIAL_CARDS: TutorialCard[] = [
    {
        title: 'Welcome',
        icon: '🚀',
        content: [
            'Build a company that can thrive in a rapidly accelerating world.',
            'Balance <b>growth</b>, <b>research</b>, and <b>risk</b> as markets and events unfold.',
            'Win by maximizing your outcomes by the end condition for the scenario.',
            'For more background about the game\'s premise, watch <a href="https://www.youtube.com/watch?v=H1pc_Jbfdjo" target="_blank" rel="noopener noreferrer">this video</a>.'
        ]
    },
    {
        title: 'Quick start (first 5 minutes)',
        icon: '⏱️',
        content: [
            'Your company is ready. Go to <b>Allocate</b> and set your first weekly budget (R&D, workforce, operations).',
            'Submit your budget, then let time run. Watch the date advance to see your first tick and how the simulation runs.',
            'Set budget and see time advance to get to the fun fast.'
        ]
    },
    {
        title: 'First crisis',
        icon: '⚠️',
        content: [
            'When the first <b>policy question</b> appears, vote (and optionally spend lobbying) – your choice affects regulations and the economy.',
            'When the first <b>black swan</b> event appears, read it and adapt: check the <b>Events</b> page, adjust allocations and markets.'
        ]
    },
    {
        title: 'Core loop',
        icon: '🧠',
        content: [
            'As time advances, review your dashboards and choose how to allocate your budget.',
            'Invest in <b>workforce</b>, <b>technology</b>, and <b>operations</b> to improve performance.',
            'Make choices and spend lobbying funds to determine policy and regulations.',
            'Your choices influence both your company and the broader economy.'
        ]
    },
    {
        title: 'Budget & allocation',
        icon: '💰',
        content: [
            'Use <b>Allocate</b> to set your weekly budget: R&D, workforce, operations, and discretionary spending.',
            'Budget is spent over the week; adjust next week based on cash flow and goals.',
            'Keep enough liquidity for costs and opportunities — negative cash hurts net worth and can make it harder to operate.'
        ]
    },
    {
        title: 'Company & workforce',
        icon: '👥',
        content: [
            'The <b>Company</b> page shows valuation, revenue, costs, market share, and asset portfolios for all player companies.',
            'The <b>Workforce</b> page shows the costs and breakdown of humans and AI employees.',
            'AIs improve and become less expensive over time.'
        ]
    },
    {
        title: 'Research & tech tree',
        icon: '🔬',
        content: [
            'The <b>Research</b> page shows the tech tree and milestones (e.g. AI Workers, AGI, Singularity).',
            'Invest in R&D to unlock patents and progress toward milestones that unlock new capabilities.',
            'Tech progress is global—your research contributes to the shared timeline.'
        ]
    },
    {
        title: 'Markets & assets',
        icon: '📈',
        content: [
            'Use <b>Markets</b> to buy and sell assets: indexes, bonds, gold, <a href="https://barrybecker4.org/programming-projects/btc-price-model/index.html" target="_blank">bitcoin</a>, real estate, and other companies\' shares.',
            'Markets move over time; manage exposure and keep enough liquidity for operations.',
            'High returns often come with high volatility. Under a Bitcoin standard, valuation and inflation dynamics change.'
        ]
    },
    {
        title: 'Policy & voting',
        icon: '🗳️',
        content: [
            'Policy questions appear as the game runs; vote and optionally spend lobbying dollars to influence outcomes.',
            'The <b>Policy</b> banner at the top shows pending questions and countdowns.',
            'Collective decisions shape regulations and the economic environment.'
        ]
    },
    {
        title: 'Deals & proposals',
        icon: '🤝',
        content: [
            'Open <b>Deals</b> from the sidebar to send or respond to proposals: M&A, licensing, partnerships.',
            'Proposals can be accepted, declined, or countered. Agreed deals are binding.',
            'Use deals to acquire companies, license tech, or coordinate with other players.'
        ]
    },
    {
        title: 'World & events',
        icon: '🌍',
        content: [
            'The <b>World</b> page shows macro state, other companies, and the global timeline.',
            'The <b>Events</b> page lists past events and current active events.',
            'Watch for <b>black swan</b> events that can reshape the game—adapt quickly when they occur.'
        ]
    },
    {
        title: 'Time & victory',
        icon: '⏱️',
        content: [
            'Use the time control in the top bar to vote on simulation speed (0–10 game-days per second).',
            'Victory goes to the player with the highest <b>net worth</b> when the game ends.',
            'The game is over when singularity reached, only one company left, time limit reached, or extinction occurs.'
        ]
    },
    {
        title: 'Bankruptcy & leaving',
        icon: '⚠️',
        content: [
            "Bankruptcy occurs when your company's valuation or share price collapses (e.g. from sustained losses or market conditions); you are then eliminated.",
            'You can <b>Declare bankruptcy</b> from the sidebar to quit and spectate; use <b>Leave</b> when the game allows.',
            'Bankrupt or resigned players can stay to watch the rest of the game.'
        ]
    },
    {
        title: 'Joining games',
        icon: '🎮',
        content: [
            'To join a game, pick an open player slot in the lobby (or paste a game link / ID on the home screen).',
            'Game IDs for Into the Singularity start with <b>its-</b>.',
            "If a game is pending, you'll see a waiting room until the host starts it.",
            'You can use the <a href="https://discord.gg/jRBq263xqs" target="_blank" rel="noopener noreferrer">Discord server</a> to find others interested in playing.'
        ]
    }
];
