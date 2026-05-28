import type { Meta, StoryObj } from '@storybook/svelte-vite';
import HostSignInPrompt from './HostSignInPrompt.svelte';

const meta = {
    title: 'Auth/HostSignInPrompt',
    component: HostSignInPrompt,
    tags: ['autodocs'],
    parameters: {
        layout: 'padded',
        backgrounds: { default: 'dark' }
    }
} satisfies Meta<typeof HostSignInPrompt>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
    args: {
        loginPath: '/login',
        message:
            'Sign in with your email to host a new adventure. Guests can join without an account.'
    }
};
