import type { Meta, StoryObj } from '@storybook/svelte-vite';
import SourceCodeLink from './SourceCodeLink.svelte';

const meta = {
    title: 'UI/SourceCodeLink',
    component: SourceCodeLink,
    tags: ['autodocs']
} satisfies Meta<typeof SourceCodeLink>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
