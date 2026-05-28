import type { Meta, StoryObj } from '@storybook/svelte-vite';
import AccountPanel from './AccountPanel.svelte';

const meta = {
    title: 'Auth/AccountPanel',
    component: AccountPanel,
    tags: ['autodocs'],
    parameters: {
        layout: 'centered',
        backgrounds: { default: 'dark' }
    }
} satisfies Meta<typeof AccountPanel>;

export default meta;
type Story = StoryObj<typeof meta>;

const sampleUser = {
    id: 'user-1',
    email: 'host@example.com',
    emailVerified: true
};

export const SignedInActive: Story = {
    args: {
        user: sampleUser,
        entitlement: { status: 'active', plan: 'lifetime' },
        isEntitled: true,
        requirePaid: false,
        onLogout: () => {}
    }
};

export const SignedInNeedsUpgrade: Story = {
    args: {
        user: sampleUser,
        entitlement: { status: 'inactive' },
        isEntitled: false,
        requirePaid: true,
        onLogout: () => {}
    }
};

export const SignedOut: Story = {
    args: {
        user: null,
        isEntitled: false,
        requirePaid: true
    }
};
