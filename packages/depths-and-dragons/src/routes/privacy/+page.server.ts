import { marked } from 'marked';
import raw from '../../../../../PRIVACY_POLICY.md?raw';

export const load = () => ({ html: marked.parse(raw) as string });
