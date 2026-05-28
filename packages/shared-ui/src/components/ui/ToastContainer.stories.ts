import type { Meta, StoryObj } from '@storybook/svelte-vite';
import ToastContainerStoryDemo from './ToastContainer.story-demo.svelte';

const meta = {
    title: 'UI/ToastContainer',
    component: ToastContainerStoryDemo,
    tags: ['autodocs'],
    parameters: {
        layout: 'fullscreen',
        backgrounds: { default: 'dark' }
    }
} satisfies Meta<typeof ToastContainerStoryDemo>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WithToasts: Story = {};
