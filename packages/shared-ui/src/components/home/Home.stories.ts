import type { Meta, StoryObj } from '@storybook/svelte-vite';
import Home from './Home.svelte';

const meta = {
    title: 'Home/Home',
    component: Home,
    tags: ['autodocs'],
    argTypes: {
        gameTitle: {
            control: { type: 'text' }
        },
        tagline: {
            control: { type: 'text' }
        },
        titleGradient: {
            control: { type: 'object' }
        },
        backgroundGradient: {
            control: { type: 'text' }
        }
    }
} satisfies Meta<Home>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
    args: {
        gameTitle: 'World Conflict',
        tagline: 'Conquer the world in this strategic multiplayer game',
        titleGradient: ['#60a5fa', '#a855f7'],
        backgroundGradient: 'linear-gradient(135deg, rgba(2, 6, 23, 0.82), rgba(15, 23, 42, 0.55))'
    },
    render: args => ({
        Component: Home,
        props: args,
        on: {
            playLobby: () => {
                console.log('Play Lobby clicked');
            },
            configureNewGame: () => {
                console.log('Configure New Game clicked');
            },
            howToPlay: () => {
                console.log('How to Play clicked');
            },
            join: async (gameId: string) => {
                console.log('Join game:', gameId);
            }
        }
    })
};

export const GalacticConflict: Story = {
    args: {
        gameTitle: 'Galactic Conflict',
        tagline: 'Battle for control of the galaxy',
        titleGradient: ['#3b82f6', '#8b5cf6', '#ec4899'],
        backgroundGradient: 'linear-gradient(135deg, rgba(15, 23, 42, 0.9), rgba(30, 41, 59, 0.7))'
    },
    render: args => ({
        Component: Home,
        props: args,
        on: {
            playLobby: () => {
                console.log('Play Lobby clicked');
            },
            configureNewGame: () => {
                console.log('Configure New Game clicked');
            },
            howToPlay: () => {
                console.log('How to Play clicked');
            },
            join: async (gameId: string) => {
                console.log('Join game:', gameId);
            }
        }
    })
};

export const CustomGradient: Story = {
    args: {
        gameTitle: 'Custom Game',
        tagline: 'A game with custom styling',
        titleGradient: ['#10b981', '#3b82f6'],
        backgroundGradient: 'linear-gradient(135deg, rgba(2, 6, 23, 0.95), rgba(15, 23, 42, 0.8))'
    },
    render: args => ({
        Component: Home,
        props: args,
        on: {
            playLobby: () => {
                console.log('Play Lobby clicked');
            },
            configureNewGame: () => {
                console.log('Configure New Game clicked');
            },
            howToPlay: () => {
                console.log('How to Play clicked');
            },
            join: async (gameId: string) => {
                console.log('Join game:', gameId);
            }
        }
    })
};
