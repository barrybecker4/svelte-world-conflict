import type { Meta, StoryObj } from '@storybook/svelte-vite';
import ChartsGridStoryDemo from './ChartsGrid.story-demo.svelte';

const meta = {
    title: 'Charts/ChartsGrid',
    component: ChartsGridStoryDemo,
    tags: ['autodocs'],
    parameters: {
        layout: 'fullscreen',
        backgrounds: { default: 'dark' }
    },
    argTypes: {
        cellCount: {
            control: { type: 'select' },
            options: [2, 3]
        }
    }
} satisfies Meta<typeof ChartsGridStoryDemo>;

export default meta;
type Story = StoryObj<typeof meta>;

export const TwoCells: Story = {
    args: {
        cellCount: 2
    }
};

export const ThreeCells: Story = {
    args: {
        cellCount: 3
    }
};
