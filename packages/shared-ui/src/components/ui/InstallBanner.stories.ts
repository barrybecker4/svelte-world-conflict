import type { Meta, StoryObj } from '@storybook/svelte-vite';
import InstallBanner from './InstallBanner.svelte';

const meta = {
    title: 'UI/InstallBanner',
    component: InstallBanner,
    tags: ['autodocs'],
    parameters: {
        docs: {
            description: {
                story: 'Shows on phones/tablets (or when Chromium offers an install prompt). Hidden when standalone or dismissed.'
            }
        }
    }
} satisfies Meta<typeof InstallBanner>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
