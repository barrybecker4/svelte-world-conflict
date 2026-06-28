import type { Meta, StoryObj } from '@storybook/svelte-vite';
import FeedbackButton from './FeedbackButton.svelte';

const meta = {
    title: 'UI/FeedbackButton',
    component: FeedbackButton,
    tags: ['autodocs'],
    argTypes: {
        title: {
            control: { type: 'text' }
        }
    }
} satisfies Meta<typeof FeedbackButton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
    args: {
        title: 'Submit Feedback'
    }
};

export const CustomTitle: Story = {
    args: {
        title: 'Send Feedback'
    }
};

export const WithClickHandler: Story = {
    args: {
        title: 'Submit Feedback'
    },
    render: args => ({
        Component: FeedbackButton,
        props: args,
        on: {
            click: () => {
                console.log('Feedback button clicked');
            }
        }
    })
};
