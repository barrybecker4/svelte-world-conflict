import type { Meta, StoryObj } from '@storybook/svelte-vite';
import HomeQuickJoin from './HomeQuickJoin.svelte';

const meta = {
    title: 'Home/HomeQuickJoin',
    component: HomeQuickJoin,
    tags: ['autodocs'],
    argTypes: {
        placeholder: {
            control: { type: 'text' }
        },
        buttonText: {
            control: { type: 'text' }
        },
        error: {
            control: { type: 'text' }
        },
        loading: {
            control: { type: 'boolean' }
        },
        showHeader: {
            control: { type: 'boolean' }
        }
    }
} satisfies Meta<typeof HomeQuickJoin>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
    args: {
        placeholder: 'Enter game ID (or paste /game/...)',
        buttonText: 'Join',
        error: null,
        loading: false,
        showHeader: true
    }
};

export const WithError: Story = {
    args: {
        placeholder: 'Enter game ID (or paste /game/...)',
        buttonText: 'Join',
        error: 'Game not found. Please check the game ID.',
        loading: false,
        showHeader: true
    }
};

export const Loading: Story = {
    args: {
        placeholder: 'Enter game ID (or paste /game/...)',
        buttonText: 'Join',
        error: null,
        loading: true,
        showHeader: true
    }
};

export const WithoutHeader: Story = {
    args: {
        placeholder: 'Enter game ID (or paste /game/...)',
        buttonText: 'Join',
        error: null,
        loading: false,
        showHeader: false
    }
};

export const CustomPlaceholder: Story = {
    args: {
        placeholder: 'Paste game URL here',
        buttonText: 'Join Game',
        error: null,
        loading: false,
        showHeader: true
    }
};
