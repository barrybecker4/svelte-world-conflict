import type { TutorialCard } from 'shared-ui';

/**
 * Tutorial cards content for the game instructions modal.
 * Separated for easier content management and localization.
 */
export const TUTORIAL_CARDS: TutorialCard[] = [
    {
        title: 'Overview (1/11)',
        icon: '🌌',
        content: [
            'Galactopoly is a <strong>space-themed Monopoly</strong> game for <strong>2-6 players</strong>.',
            'Buy <strong>planets</strong>, build <strong>colonies and cities</strong>, and collect <strong>taxes</strong>.',
            'Players start with <strong>1500 credits</strong> and move around the board using dice.',
            'The last player standing or the one with the <strong>most assets</strong> wins!'
        ]
    },
    {
        title: 'Objective (2/11)',
        icon: '🎯',
        content: [
            'Win by being the <strong>last player standing</strong> - eliminate all opponents.',
            'If the game continues, the player with the <strong>most total assets</strong> wins.',
            'Assets include: <strong>credits</strong>, <strong>planets</strong>, <strong>colonies</strong>, and <strong>cities</strong>.',
            'Bankrupt players are eliminated and their assets return to the bank.'
        ]
    },
    {
        title: 'Basic Gameplay (3/11)',
        icon: '🎲',
        content: [
            'On your turn, <strong>roll two dice</strong> and move your token that many spaces.',
            'If you roll <strong>doubles</strong>, you get to roll again (but 3 doubles in a row sends you to <strong>Interstellar Prison</strong>).',
            'When you pass <strong>Hyperwarp</strong> (the starting space), collect credits.',
            'Landing on different spaces triggers different actions: buying planets, paying rent, drawing cards, or special events.'
        ]
    },
    {
        title: 'Planets (4/11)',
        icon: '🪐',
        content: [
            '<strong>Planets</strong> are the properties you can buy - they replace streets in traditional Monopoly.',
            'Planets are organized into <strong>solar systems</strong> (color groups) of 2-3 planets each.',
            'Owning all planets in a <strong>solar system</strong> allows you to build <strong>colonies and cities</strong>.',
            'Each planet has a <strong>base rent</strong> that increases dramatically with colonies and cities.'
        ]
    },
    {
        title: 'Buying Planets (5/11)',
        icon: '💰',
        content: [
            'When you land on an <strong>unowned planet</strong>, you can choose to buy it.',
            'If you have enough credits, a dialog will ask if you want to purchase it.',
            'If you need more credits, you can <strong>mortgage</strong> planets you already own to raise funds.'
        ]
    },
    {
        title: 'Rent & Taxes (6/11)',
        icon: '💸',
        content: [
            'Landing on a planet owned by another player requires paying <strong>rent</strong> (taxes).',
            'Rent is <strong>automatically deducted</strong> from your credits with visual feedback.',
            'Base rent is low, but rent increases significantly with <strong>colonies</strong> and <strong>cities</strong>.',
            'If you cannot afford rent, you must <strong>sell buildings</strong> or <strong>mortgage planets</strong> to pay.'
        ]
    },
    {
        title: 'Building (7/11)',
        icon: '🏗️',
        content: [
            'At the start of your turn, if you own a complete <strong>solar system</strong>, you can build before rolling.',
            'Build <strong>colonies</strong> (replaces houses) - up to 4 per planet before building a city.',
            'Build <strong>cities</strong> (replaces hotels) - replaces all 4 colonies on a planet.',
            'Colonies and cities <strong>collect taxes</strong> instead of rent, dramatically increasing income from opponents.'
        ]
    },
    {
        title: 'Spaceports (8/11)',
        icon: '🚀',
        content: [
            '<strong>Spaceports</strong> replace railroads in traditional Monopoly.',
            'There are 4 spaceports: <strong>Alpha</strong>, <strong>Beta</strong>, <strong>Gamma</strong>, and <strong>Delta</strong>.',
            'Rent increases based on how many spaceports you own: 1 = 25 credits, 2 = 50, 3 = 100, 4 = 200.',
            'Spaceports are valuable investments and cannot have colonies or cities built on them.'
        ]
    },
    {
        title: 'Utilities (9/11)',
        icon: '⚡',
        content: [
            'There are 2 utilities: <strong>Fusion Power Company</strong> and <strong>Waste Disposal</strong>.',
            'Rent is based on the <strong>dice roll</strong> that landed the player on the utility.',
            'If you own 1 utility: rent = <strong>4x the dice roll</strong>.',
            'If you own both utilities: rent = <strong>10x the dice roll</strong> - very profitable!'
        ]
    },
    {
        title: 'Special Spaces (10/11)',
        icon: '⭐',
        content: [
            '<strong>Hyperwarp</strong> (Go) - Collect credits when passing or landing here.',
            '<strong>Interstellar Prison</strong> (Jail) - Pay 50 credits or roll doubles to get out. Max 3 turns.',
            '<strong>Lottery</strong> (Free Parking) - Collect a payout when landing here.',
            '<strong>Random Events</strong> (Chance) - Movement and high-stakes opportunities.',
            '<strong>Social Administration</strong> (Community Chest) - Credits and social welfare events.'
        ]
    },
    {
        title: 'Bankruptcy (11/11)',
        icon: '💀',
        content: [
            'If you cannot pay rent or fees, you must <strong>sell colonies and cities</strong> at half price.',
            'You can also <strong>mortgage planets</strong> to raise credits (worth half their purchase price).',
            'If you still cannot pay, you are <strong>eliminated</strong> and all your assets return to the bank.',
            'Mortgaged planets can be unmortgaged by paying the mortgage value plus 10% interest.'
        ]
    }
];

export const TOTAL_TUTORIAL_CARDS = TUTORIAL_CARDS.length;
