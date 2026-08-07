import type { Meta, StoryObj } from '@storybook/svelte-vite';
import AccordionStoryDemo from './Accordion.story-demo.svelte';

const meta = {
    title: 'UI/Accordion',
    component: AccordionStoryDemo,
    tags: ['autodocs'],
    argTypes: {
        value: {
            control: { type: 'select' },
            options: ['topic', 'classroom', 'teacher', null]
        }
    }
} satisfies Meta<typeof AccordionStoryDemo>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
    args: {
        value: 'topic'
    }
};

export const ClassroomOpen: Story = {
    args: {
        value: 'classroom'
    }
};

export const Collapsed: Story = {
    args: {
        value: null
    }
};
