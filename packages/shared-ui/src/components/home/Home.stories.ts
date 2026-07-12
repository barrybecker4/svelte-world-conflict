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
} satisfies Meta<typeof Home>;

export default meta;
type Story = StoryObj<typeof meta>;

const storyActions = {
    onPlayLobby: () => console.log('Play Lobby clicked'),
    onConfigureNewGame: () => console.log('Configure New Game clicked'),
    onHowToPlay: () => console.log('How to Play clicked')
};

export const Default: Story = {
    args: {
        gameTitle: 'World Conflict',
        tagline: 'Conquer the world in this strategic multiplayer game',
        titleGradient: ['#60a5fa', '#a855f7'],
        backgroundGradient: 'linear-gradient(135deg, rgba(2, 6, 23, 0.67), rgba(15, 23, 42, 0.40))',
        openGamesCount: 0,
        ...storyActions
    }
};

export const WithOpenGames: Story = {
    args: {
        gameTitle: 'World Conflict',
        tagline: 'Conquer the world in this strategic multiplayer game',
        titleGradient: ['#60a5fa', '#a855f7'],
        backgroundGradient: 'linear-gradient(135deg, rgba(2, 6, 23, 0.67), rgba(15, 23, 42, 0.40))',
        openGamesCount: 3,
        ...storyActions
    }
};

export const GalacticConflict: Story = {
    args: {
        gameTitle: 'Galactic Conflict',
        tagline: 'Battle for control of the galaxy',
        titleGradient: ['#3b82f6', '#8b5cf6', '#ec4899'],
        backgroundGradient: 'linear-gradient(135deg, rgba(15, 23, 42, 0.9), rgba(30, 41, 59, 0.7))',
        openGamesCount: 2,
        ...storyActions
    }
};

export const CustomGradient: Story = {
    args: {
        gameTitle: 'Custom Game',
        tagline: 'A game with custom styling',
        titleGradient: ['#10b981', '#3b82f6'],
        backgroundGradient: 'linear-gradient(135deg, rgba(2, 6, 23, 0.95), rgba(15, 23, 42, 0.8))',
        openGamesCount: 0,
        ...storyActions
    }
};
