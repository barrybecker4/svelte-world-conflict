import type { Meta, StoryObj } from '@storybook/svelte-vite';
import CopyToClipboardButton from './CopyToClipboardButton.svelte';

const meta = {
    title: 'UI/CopyToClipboardButton',
    component: CopyToClipboardButton,
    tags: ['autodocs'],
    argTypes: {
        text: {
            control: { type: 'text' }
        },
        size: {
            control: { type: 'select' },
            options: ['sm', 'md', 'lg']
        },
        variant: {
            control: { type: 'select' },
            options: ['default', 'primary', 'danger']
        },
        showCopiedText: {
            control: { type: 'boolean' }
        },
        copiedDurationMs: {
            control: { type: 'number' }
        }
    }
} satisfies Meta<typeof CopyToClipboardButton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
    args: {
        text: 'game-123-abc',
        size: 'sm',
        variant: 'default',
        showCopiedText: false,
        copiedDurationMs: 1200
    }
};

export const WithCopiedText: Story = {
    args: {
        text: 'game-123-abc',
        size: 'sm',
        variant: 'default',
        showCopiedText: true,
        copiedText: 'Copied!',
        copiedDurationMs: 1200
    }
};

export const PrimaryVariant: Story = {
    args: {
        text: 'https://example.com/game/abc123',
        size: 'md',
        variant: 'primary',
        showCopiedText: false
    }
};

export const DangerVariant: Story = {
    args: {
        text: 'danger-zone-id',
        size: 'md',
        variant: 'danger',
        showCopiedText: false
    }
};

export const LargeSize: Story = {
    args: {
        text: 'large-button-text',
        size: 'lg',
        variant: 'default',
        showCopiedText: true
    }
};

export const LongText: Story = {
    args: {
        text: 'This is a very long text that will be copied to clipboard when clicked',
        size: 'md',
        variant: 'default',
        showCopiedText: true
    }
};
