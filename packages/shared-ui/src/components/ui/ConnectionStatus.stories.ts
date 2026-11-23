import type { Meta, StoryObj } from '@storybook/svelte-vite';
import ConnectionStatus from './ConnectionStatus.svelte';

const meta = {
    title: 'UI/ConnectionStatus',
    component: ConnectionStatus,
    tags: ['autodocs'],
    argTypes: {
        isConnected: {
            control: { type: 'boolean' }
        },
        connecting: {
            control: { type: 'boolean' }
        },
        finished: {
            control: { type: 'boolean' }
        },
        size: {
            control: { type: 'select' },
            options: ['sm', 'md', 'lg']
        }
    }
} satisfies Meta<typeof ConnectionStatus>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Connected: Story = {
    args: {
        isConnected: true,
        size: 'md'
    }
};

export const Disconnected: Story = {
    args: {
        isConnected: false,
        size: 'md'
    }
};

export const Connecting: Story = {
    args: {
        isConnected: false,
        connecting: true,
        size: 'md'
    }
};

export const Finished: Story = {
    args: {
        isConnected: false,
        finished: true,
        size: 'md'
    }
};

export const Sizes: Story = {
    args: {
        isConnected: true,
        size: 'md'
    }
};
