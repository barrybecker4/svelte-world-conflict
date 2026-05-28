import type { Meta, StoryObj } from '@storybook/svelte-vite';
import LoginForm from './LoginForm.svelte';

const meta = {
    title: 'Auth/LoginForm',
    component: LoginForm,
    tags: ['autodocs'],
    parameters: {
        layout: 'centered',
        backgrounds: { default: 'dark' }
    }
} satisfies Meta<typeof LoginForm>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
    args: {
        title: 'Sign in to host a game',
        subtitle: 'We will email you a one-time sign-in link. No password needed.',
        requestLinkUrl: '/api/auth/request-link',
        nextPath: ''
    }
};
